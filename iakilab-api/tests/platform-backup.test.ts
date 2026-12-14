import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { localBackupPackage } from '../src/lib/local-backup-package.js'
import { digest } from '../src/lib/crypto.js'
import { randomUUID } from 'node:crypto'
import { PassThrough } from 'node:stream'
import { expect, it, vi } from 'vitest'
import { buildApp } from '../src/app.js'
import { makeAuthServices } from '../src/use-cases/_factories/make-auth-services.js'
import { makeReportReadingUseCases } from '../src/use-cases/_factories/make-report-reading-use-cases.js'
import { PlatformBackupUseCase } from '../src/use-cases/backups/platform-backup.js'
import { MemoryAuth } from './memory-auth.js'

it('exige SUPER_ADMIN, drena requisições existentes e entrega um pacote autenticado', async () => {
  const database = process.env.RUN_PLATFORM_BACKUP_TESTS === 'true' ? process.env.DATABASE_URL : undefined
  if (process.env.RUN_PLATFORM_BACKUP_TESTS === 'true') {
    const url = new URL(database ?? '')
    if (url.hostname !== '127.0.0.1' || url.pathname !== '/iakilab_test' || !url.port || url.port === '5432')
      throw new Error('Use um PostgreSQL iakilab_test descartável em loopback.')
  }
  const temp = database ? await mkdtemp(join(tmpdir(), 'iakilab-platform-backup-test-')) : undefined
  const origin = 'https://painel.example.test'
  const repository = new MemoryAuth()
  const administrator = randomUUID()
  const laboratoryId = randomUUID()
  repository.users = [{ id: administrator, name:'Fictício', email:'backup@example.test',
    passwordHash:'unused', globalRole:'USER', active:true }]
  repository.links = [{ laboratoryId, userId: administrator, role:'ADMIN', active:true,
    laboratory:{ id:laboratoryId, name:'Fictício', active:true } }]
  const authentication = makeAuthServices(repository, 'unused')
  const generate = vi.fn(async () => {
    if (database && temp) return localBackupPackage({
      recipients:join(temp,'recipients'), environment:'fixture', commit:'a'.repeat(40),
    },join(temp,'volume'),database)

    const stream = new PassThrough()
    stream.end('encrypted-example')
    return { stream, discard: () => stream.destroy(), name:'iakilab-2026-12-11T00-00-00-000Z.age',
      sha256:'a'.repeat(64), size:17 }
  })
  const backup = new PlatformBackupUseCase(generate)
  const reports = makeReportReadingUseCases({
    async list() { return { rows:[], total:0 } }, async find() { return null },
  }, { async read() { return Buffer.alloc(0) } })
  const config = { jwtSecret:'x'.repeat(60), origins:[origin], cookieSecure:true, storageRoot:'/unused',
    platformBackup:{ recipients:'/unused', environment:'test', commit:'a'.repeat(40) } }
  const app = await buildApp(config, { authentication, reports, platformBackup:backup })
  try {
    if (temp) {
      const key = join(temp,'identity')
      execFileSync('age-keygen',['-o',key],{stdio:'ignore'})
      await writeFile(join(temp,'recipients'),execFileSync('age-keygen',['-y',key]))
      await mkdir(join(temp,'volume'))
      await writeFile(join(temp,'volume','fixture.txt'),'Synthetic document')
    }
    const sessionId = randomUUID()
    await repository.createSession({
      id:sessionId, userId:administrator, laboratoryId, currentRefreshHash:randomUUID(),
      expiresAt:new Date(Date.now()+60_000), revokedAt:null,
    })
    const headers = { authorization:'Bearer '+app.jwt.sign({ sub:administrator, sid:sessionId, type:'access' }), origin }
    const url = '/platform/backup'
    expect((await app.inject({ url })).statusCode).toBe(401)
    expect((await app.inject({ url, headers })).statusCode).toBe(403)
    expect((await app.inject({ url, headers, method:'POST', payload:{confirmed:true} })).statusCode).toBe(403)
    expect(generate).not.toHaveBeenCalled()
    repository.users[0].globalRole='SUPER_ADMIN'
    expect((await app.inject({ url, headers })).json()).toEqual({enabled:true,exporting:false})
    expect((await app.inject({ url, headers, method:'POST', payload:{} })).statusCode).toBe(400)
    const release = backup.enter()
    const download = app.inject({ url, headers, method:'POST', payload:{confirmed:true} }).then(value=>value)
    try {
      await vi.waitFor(async () => expect((await app.inject({ url, headers })).json().exporting).toBe(true))
      expect(generate).not.toHaveBeenCalled()
      const worker = vi.fn(async () => {})
      await backup.runBackground(worker)
      expect(worker).not.toHaveBeenCalled()
      expect((await app.inject({ url:'/users/me', headers })).statusCode).toBe(503)
      expect((await app.inject({ url:'/health' })).statusCode).toBe(200)
      expect((await app.inject({ url, headers, method:'POST', payload:{confirmed:true} })).statusCode).toBe(409)
    } finally { release() }
    const result = await download
    expect(result.statusCode).toBe(200)
    if (temp) {
      const file = join(temp,'response.age')
      await writeFile(file,result.rawPayload)
      expect(result.headers['x-iakilab-backup-sha256']).toBe(digest(result.rawPayload))
      expect(execFileSync('python3',['scripts/backup-local.py','verify','--package',file,
        '--identity',join(temp,'identity')],{encoding:'utf8'})).toContain('Pacote íntegro')
    } else {
      expect(result.body).toBe('encrypted-example')
      generate.mockImplementationOnce(() => localBackupPackage(config.platformBackup, '/unused', 'invalid-url'))
      const log = vi.spyOn(console, 'error').mockImplementation(() => {})
      try {
        const failed = await app.inject({ url, headers, method:'POST', payload:{confirmed:true} })
        expect(failed.statusCode).toBe(502)
        expect(failed.json()).toEqual({ code:'BACKUP_EXPORT_FAILED', message:'BACKUP_EXPORT_FAILED' })
        expect((await app.inject({ url, headers })).json().exporting).toBe(false)
      } finally { log.mockRestore() }
      expect(result.headers['x-iakilab-backup-sha256']).toBe('a'.repeat(64))
    }
    expect((await app.inject({ url:'/users/me', headers })).statusCode).toBe(200)
  } finally {
    await app.close()
    if (temp) await rm(temp,{recursive:true,force:true})
  }
}, 60_000)

it('aguarda a gravação após desconexão e libera a pausa sem depender de onResponse', async () => {
  const { default: Fastify } = await import('fastify')
  const { backupRoutes } = await import('../src/http/controllers/backups/routes.js')
  const app = Fastify()
  const generate = vi.fn(async () => { throw new Error('fixture') })
  const backup = new PlatformBackupUseCase(generate)
  await backupRoutes(app, makeAuthServices(new MemoryAuth(), 'unused').auth, backup, true)
  const started = Promise.withResolvers<void>()
  const write = Promise.withResolvers<void>()
  const send = Promise.withResolvers<void>()
  app.post('/fixture', { onSend: async (_request, _reply, payload) => {
    await send.promise
    return payload
  } }, async (_request, reply) => {
    reply.raw.emit('close')
    started.resolve()
    await write.promise
    return 'ok'
  })
  const request = expect(app.inject({ method:'POST', url:'/fixture' })).rejects.toThrow('response destroyed before completion')
  try {
    await started.promise
    const actor = { role:'SUPER_ADMIN' } as import('../src/domain.js').Actor
    const attempt = backup.execute(actor, 'export')
    const result = expect(attempt).rejects.toThrow('fixture')
    expect(generate).not.toHaveBeenCalled()
    write.resolve()
    await result
    expect(generate).toHaveBeenCalledOnce()
    send.resolve()
    await request
    const release = backup.enter()
    const next = expect(backup.execute(actor, 'export')).rejects.toThrow('fixture')
    expect(generate).toHaveBeenCalledOnce()
    release()
    await next
  } finally {
    write.resolve()
    send.resolve()
    await app.close()
  }
})

it('distingue tarefas de fundo e requisições no timeout e retoma o serviço', async () => {
  const generate = vi.fn()
  const backup = new PlatformBackupUseCase(generate)
  const release = backup.enter()
  const worker = Promise.withResolvers<void>()
  const running = backup.runBackground(() => worker.promise)
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.useFakeTimers()
  try {
    const actor = { role:'SUPER_ADMIN' } as import('../src/domain.js').Actor
    const failure = expect(backup.execute(actor,'export')).rejects.toMatchObject({ status:503, code:'BACKUP_DRAIN_TIMEOUT' })
    await vi.advanceTimersByTimeAsync(30_000)
    await failure
    expect(generate).not.toHaveBeenCalled()
    expect(JSON.parse(log.mock.calls[0][0])).toMatchObject({event:'BACKUP_DRAIN_TIMEOUT', requests:1, background:1})
    const resumed = backup.enter()
    resumed()
  } finally {
    vi.useRealTimers()
    log.mockRestore()
    release()
    worker.resolve()
    await running
  }
})
