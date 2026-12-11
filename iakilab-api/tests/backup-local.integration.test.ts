import { spawn, execFileSync, type ChildProcess } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { PDFDocument } from 'pdf-lib'
import { expect, it } from 'vitest'
import type { Actor } from '../src/domain.js'
import { A1CredentialStore } from '../src/lib/a1-credential-store.js'
import { digest } from '../src/lib/crypto.js'
import { LocalPdfStorage } from '../src/lib/pdf-storage.js'
import { PrismaAuthRepository } from '../src/repositories/prisma/prisma-auth-repository.js'
import { PrismaOfficialOrderRepository } from '../src/repositories/prisma/prisma-official-order-repository.js'
import { PrismaReportDraftsRepository } from '../src/repositories/prisma/prisma-report-drafts-repository.js'
import { PrismaReportIssuanceRepository } from '../src/repositories/prisma/prisma-report-issuance-repository.js'
import { PrismaReportsRepository } from '../src/repositories/prisma/prisma-reports-repository.js'
import { AuthService } from '../src/use-cases/auth/auth-service.js'
import { IssueReportUseCase } from '../src/use-cases/reports/issue-report.js'
import { StartRectificationUseCase } from '../src/use-cases/reports/start-rectification.js'
import { OfficialOrderUseCase } from '../src/use-cases/service-orders/official-order.js'
import { GetLaboratoryProfileUseCase } from '../src/use-cases/users/get-laboratory-profile.js'

const origin = 'https://backup-homolog.example.test'
const publicOrigin = 'https://consulta.example.test'

it.runIf(process.env.RUN_BACKUP_TESTS === 'true')(
  'reconstrói uma API isolada a partir do pacote age e mantém PDFs, assinatura e histórico de consulta',
  async () => {
    const source = new URL(process.env.DATABASE_URL ?? '')
    const target = new URL(process.env.BACKUP_TEST_TARGET_URL ?? '')
    if (source.hostname !== '127.0.0.1' || target.hostname !== source.hostname ||
        source.pathname !== '/iakilab_test' || target.pathname !== '/iakilab' ||
        source.port !== target.port || source.port === '5432' || !source.port)
      throw new Error('Use um cluster local descartável em uma porta dedicada, com iakilab_test e iakilab')
    const python = process.env.BACKUP_TEST_A1_PYTHON
    if (!python) throw new Error('Informe BACKUP_TEST_A1_PYTHON com pyHanko instalado')

    const temp = await mkdtemp(join(tmpdir(), 'iakilab-backup-test-'))
    const root = join(temp, 'source')
    const restored = join(temp, 'restored')
    const db = new PrismaClient()
    const restoredDb = new PrismaClient({ datasourceUrl: target.href })
    let server: ChildProcess | undefined
    try {
      expect(await db.laboratory.count()).toBe(0)
      const storage = new LocalPdfStorage(root)
      const laboratoryId = randomUUID()
      await db.laboratory.create({ data: { id: laboratoryId, slug: 'backup-ficticio', name: 'Laboratório Fictício' } })
      const password = 'synthetic-local-password'
      const user = await db.user.create({ data: {
        name: 'Admin fictício', email: 'backup@example.test', passwordHash: await bcrypt.hash(password, 4),
      } })
      await db.laboratoryMembership.create({ data: { userId: user.id, laboratoryId, role: 'ADMIN' } })
      const actor: Actor = { user, laboratoryId, role: 'ADMIN', sessionId: randomUUID() }
      const scope = { actor }
      const authRepository = new PrismaAuthRepository(db)
      const auth = new AuthService(authRepository)
      const reports = new PrismaReportsRepository(db)
      const issuance = new PrismaReportIssuanceRepository(db)
      const drafts = new PrismaReportDraftsRepository(db)
      const order = await db.serviceOrder.create({ data: {
        laboratoryId, number: '000123', internalUnit: 'Solicitante fictício',
        requestedService: 'Validação de recuperação', operationalClosedAt: new Date(),
      } })
      const bytes = async (label: string) => {
        const pdf = await PDFDocument.create()
        pdf.addPage().drawText(label)
        return Buffer.from(await pdf.save())
      }
      const save = async (pdf: Buffer) => {
        const file = await storage.savePdf(laboratoryId, pdf)
        return { storageKey: file.storageKey, byteLength: file.byteLength, sha256: file.sha256 }
      }

      const openssl = (...args: string[]) => execFileSync('openssl', args, { cwd: temp, stdio: 'ignore' })
      await writeFile(join(temp, 'password'), password, { mode: 0o600 })
      await writeFile(join(temp, 'signer.ext'), 'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,nonRepudiation\n')
      openssl('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-subj', '/CN=Backup Test CA',
        '-days', '2', '-keyout', 'root.key', '-out', 'root.pem', '-addext', 'basicConstraints=critical,CA:TRUE')
      openssl('req', '-new', '-newkey', 'rsa:2048', '-nodes', '-subj', '/CN=Synthetic Backup A1',
        '-keyout', 'signer.key', '-out', 'signer.csr')
      openssl('x509', '-req', '-in', 'signer.csr', '-CA', 'root.pem', '-CAkey', 'root.key', '-CAcreateserial',
        '-days', '2', '-extfile', 'signer.ext', '-out', 'signer.pem')
      openssl('pkcs12', '-export', '-inkey', 'signer.key', '-in', 'signer.pem', '-certfile', 'root.pem',
        '-out', 'signer.p12', '-passout', 'file:password')
      const managementKey = randomBytes(32)
      const store = new A1CredentialStore(join(root, '.a1'), managementKey, python, publicOrigin)
      const material = {
        certificate: (await readFile(join(temp, 'signer.p12'))).toString('base64'),
        trustRoot: (await readFile(join(temp, 'root.pem'))).toString('base64'),
        password: Buffer.from(password).toString('base64'),
      }
      await store.save(laboratoryId, material)
      const initialPdf = await bytes('Original fictício importado')
      const initialFile = await save(initialPdf)
      const draft = await drafts.createDraft(laboratoryId, user.id, {
        identification: 'LAB-TESTE-001', customerName: 'Cliente fictício', kind: 'PDF_UPLOAD', draftData: {},
      }, initialFile)
      await db.report.update({ where: { id: draft.id }, data: { serviceOrderId: order.id, stage: 'VALIDATED' } })
      const issue = new IssueReportUseCase(new GetLaboratoryProfileUseCase(auth, authRepository), reports, issuance,
        storage, () => ({ publicOrigin, signer: { signAndVerify: (pdf, reason) =>
          store.withSigner(material, signer => signer.signAndVerify(pdf, reason)) } }), true)
      const signed = await issue.execute(scope, draft.id, draft.revision)
      const rectified = await new StartRectificationUseCase(auth, reports, issuance, true)
        .execute(scope, signed.id, 'Correção fictícia para o ensaio')
      const edited = await drafts.transition(laboratoryId, rectified.id, {
        revision: rectified.revision, from: 'DRAFT', to: 'DRAFT', actorId: user.id,
        action: 'RECTIFICATION_PDF_REPLACED', original: await save(await bytes('Retificação fictícia')),
      })
      await db.report.update({ where: { id: rectified.id }, data: { stage: 'VALIDATED' } })
      const corrected = await issue.execute(scope, rectified.id, edited!.revision)
      const signedBytes = async (id: string) => {
        const report = await reports.find(laboratoryId, id)
        const file = report!.versions[0].files.find(file => file.kind === 'SIGNED')!
        return storage.read(file.storageKey, file.sha256, file.byteLength)
      }
      const originalSigned = await signedBytes(signed.id)
      const originalCorrected = await signedBytes(corrected.id)
      const official = new OfficialOrderUseCase(auth, new PrismaOfficialOrderRepository(db), storage, storage)
      await official.execute(scope, order.id, { action: 'publish', previous: 0 })
      const officialPdf = await official.execute(scope, order.id, { action: 'download', version: 1 })
      const evidence = await save(await bytes('Anexo fictício'))
      const device = await db.fieldDevice.create({ data: { laboratoryId, code: 'EQ-001', type: 'Teste', name: 'Equipamento fictício' } })
      const event = await db.fieldDeviceEvent.create({ data: {
        laboratoryId, deviceId: device.id, kind: 'calibration', occurredAt: new Date(), evidence, record: {},
      } })
      const identity = join(temp, 'key')
      const otherIdentity = join(temp, 'wrong-key')
      const recipients = join(temp, 'recipients')
      for (const key of [identity, otherIdentity]) execFileSync('age-keygen', ['-o', key], { stdio: 'ignore' })
      await writeFile(recipients, execFileSync('age-keygen', ['-y', identity]))
      const env = { ...process.env, PGHOST: source.hostname, PGPORT: source.port,
        PGDATABASE: source.pathname.slice(1), PGUSER: decodeURIComponent(source.username),
        PGPASSWORD: decodeURIComponent(source.password) }
      const backup = (...args: string[]) => execFileSync('python3', ['scripts/backup-local.py', ...args],
        { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
      const packagePath = join(temp, 'backup.age')
      const create = (output: string, volume?: string[]) => backup('create', ...(volume ?? ['--volume', root]),
        '--environment', 'fixture', '--commit', execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
        '--recipients', recipients, '--output', output, '--writes-paused')
      const verify = (file = packagePath, key = identity) => backup('verify', '--package', file, '--identity', key)
      const restore = (volume = restored) => backup('restore', '--package', packagePath, '--identity', identity,
        '--volume', volume, '--database', target.pathname.slice(1), '--port', target.port,
        '--user', decodeURIComponent(target.username), '--isolated')

      // Empacota a via de entrada usada na extração da Railway e confirma o transporte em binário.
      const stagedSource = join(temp, 'pdfs')
      await rename(root, stagedSource)
      const tarPath = join(temp, 'volume.tar')
      execFileSync('tar', ['-C', temp, '-cf', tarPath, 'pdfs'])
      const transferred = join(temp, 'downloaded.tar')
      await writeFile(transferred, execFileSync('cat', [tarPath]))
      expect(digest(await readFile(transferred))).toBe(digest(await readFile(tarPath)))
      await rename(stagedSource, root)

      const startBackup = performance.now()
      expect(create(packagePath, ['--volume-tar', transferred])).toContain('Pacote criptografado criado')
      const backupSeconds = (performance.now() - startBackup) / 1000
      expect(verify()).toContain('Pacote íntegro')
      expect(() => verify(packagePath, otherIdentity)).toThrow(/identidade de recuperação incorreta/)
      const damaged = join(temp, 'damaged.age')
      const corrupted = await readFile(packagePath)
      corrupted[corrupted.length - 1] ^= 1
      await writeFile(damaged, corrupted)
      expect(() => verify(damaged)).toThrow()
      await rename(join(root, initialFile.storageKey), join(temp, 'missing.pdf'))
      expect(() => create(join(temp, 'missing.age'))).toThrow(/Arquivo ausente. Registro ReportFile/)
      await rename(join(temp, 'missing.pdf'), join(root, initialFile.storageKey))
      await rename(root, join(temp, 'volume-origem-indisponivel'))

      const startRestore = performance.now()
      expect(restore()).toContain('Restauração concluída')
      const restoreSeconds = (performance.now() - startRestore) / 1000
      expect(() => restore(join(temp, 'already-used-db'))).toThrow(/O banco de destino contém/)
      const port = process.env.BACKUP_TEST_HTTP_PORT ?? '45822'
      server = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
        env: { ...process.env, APP_ENV: 'homologation', HOST: '127.0.0.1', PORT: port,
          PUBLIC_REPORT_ORIGIN: publicOrigin, WEB_ORIGINS: origin, COOKIE_SECURE: 'false',
          DATABASE_URL: target.href, STORAGE_ROOT: restored, DOCUMENT_ARCHIVE_ENABLED: 'false',
          JWT_SECRET: randomBytes(40).toString('hex'), A1_MANAGEMENT_KEY: managementKey.toString('hex'),
          A1_PYTHON: python, ENABLE_REPORT_RECTIFICATION: 'true' },
        stdio: 'ignore',
      })
      const request = (path: string, options?: RequestInit) => fetch('http://127.0.0.1:' + port + path, options)
      let ready = false
      for (let attempt = 0; attempt < 120 && !ready; attempt++) {
        ready = await request('/health').then(response => response.ok).catch(() => false)
        if (!ready) await new Promise(resolve => setTimeout(resolve, 250))
      }
      expect(ready).toBe(true)
      const session = await request('/sessions', { method: 'POST', headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({ email: user.email, password }) })
      expect(session.status).toBe(200)
      const headers = { authorization: 'Bearer ' + (await session.json()).accessToken }
      const detail = await request('/service-orders/' + order.id, { headers })
      expect(detail.status).toBe(200)
      expect(await detail.json()).toMatchObject({ number: order.number })
      const downloaded = async (path: string) => {
        const response = await request(path, { headers })
        expect(response.status).toBe(200)
        return Buffer.from(await response.arrayBuffer())
      }
      expect(digest(await downloaded('/pdf/' + signed.id + '?variant=original'))).toBe(digest(initialPdf))
      const recovered = await downloaded('/pdf/' + signed.id)
      const recoveredCorrected = await downloaded('/pdf/' + corrected.id)
      expect(digest(recovered)).toBe(digest(originalSigned))
      expect(digest(recoveredCorrected)).toBe(digest(originalCorrected))
      expect(digest(await downloaded('/service-orders/' + order.id + '/official-pdfs/1'))).toBe(digest(officialPdf))
      const restoredEvent = await restoredDb.fieldDeviceEvent.findUniqueOrThrow({ where: { id: event.id } })
      expect(restoredEvent.evidence).toEqual(evidence)
      expect(digest(await readFile(join(restored, evidence.storageKey)))).toBe(evidence.sha256)
      const restoredSigner = new A1CredentialStore(join(restored, '.a1'), managementKey, python, publicOrigin)
      const restoredMaterial = await restoredSigner.load(laboratoryId)
      expect(restoredMaterial).toEqual(material)
      await restoredSigner.withSigner(restoredMaterial!, async signer => {
        await signer.verify(recovered)
        await signer.verify(recoveredCorrected)
      })
      expect(await request('/public/reports/' + signed.publicCode).then(response => response.json()))
        .toMatchObject({ documentStatus: 'SUPERSEDED', currentCode: corrected.publicCode })
      expect(await request('/public/reports/' + corrected.publicCode).then(response => response.json()))
        .toMatchObject({ documentStatus: 'CURRENT' })
      expect(digest(await downloaded('/public/reports/' + signed.publicCode + '/pdf'))).toBe(digest(originalSigned))
      expect(digest(await downloaded('/public/reports/' + corrected.publicCode + '/pdf'))).toBe(digest(originalCorrected))
      console.info('Backup completo em segundos', backupSeconds.toFixed(2), 'restauração', restoreSeconds.toFixed(2))
      console.info('SHA-256 do laudo recuperado', digest(recovered), 'da retificação', digest(recoveredCorrected))
    } finally {
      if (server && server.exitCode === null && server.signalCode === null) {
        server.kill()
        await once(server, 'exit')
      }
      await Promise.all([db.$disconnect(), restoredDb.$disconnect()])
      await rm(temp, { recursive: true, force: true })
    }
  }, 180_000,
)
