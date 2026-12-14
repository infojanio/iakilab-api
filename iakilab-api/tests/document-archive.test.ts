import { makeExportLaboratoryReports } from '../src/use-cases/_factories/make-export-laboratory-reports.js'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { expect, it, vi } from 'vitest'
import { loadConfig } from '../src/config.js'
import { AppError, type Actor } from '../src/domain.js'
import { digest } from '../src/lib/crypto.js'
import { ArchiveConflict, copyToArchive, type ArchiveObjects } from '../src/lib/document-archive.js'
import { PdfA1 } from '../src/lib/pdf-a1.js'
import { r2Archive } from '../src/lib/r2-archive.js'
import { LocalPdfStorage } from '../src/lib/pdf-storage.js'
import { PrismaAuthRepository } from '../src/repositories/prisma/prisma-auth-repository.js'
import { PrismaDocumentArchive } from '../src/repositories/prisma/prisma-document-archive.js'
import { PrismaOfficialOrderRepository } from '../src/repositories/prisma/prisma-official-order-repository.js'
import { PrismaReportIssuanceRepository } from '../src/repositories/prisma/prisma-report-issuance-repository.js'
import { PrismaReportsRepository } from '../src/repositories/prisma/prisma-reports-repository.js'
import { AuthService } from '../src/use-cases/auth/auth-service.js'
import { DownloadPublicReportUseCase } from '../src/use-cases/reports/download-public-report.js'
import { GetPublicReportUseCase } from '../src/use-cases/reports/get-public-report.js'
import { IssueReportUseCase } from '../src/use-cases/reports/issue-report.js'
import { StartRectificationUseCase } from '../src/use-cases/reports/start-rectification.js'
import { OfficialOrderUseCase } from '../src/use-cases/service-orders/official-order.js'
import { GetLaboratoryProfileUseCase } from '../src/use-cases/users/get-laboratory-profile.js'

function externalStorage() {
  const objects = new Map<string, Buffer>()
  const remote = {
    read: vi.fn(async (key: string) => objects.get(key)),
    create: vi.fn(async (key: string, bytes: Buffer) => {
      if (!objects.has(key)) objects.set(key, Buffer.from(bytes))
    }),
  } satisfies ArchiveObjects
  return { remote, objects }
}

async function localS3() {
  const bucket = '/iakilab-backups/'
  const objects = new Map<string, Buffer>()
  const racedObjects = new Map<string, Buffer>()
  const puts: string[] = []
  let rejectWrites = false
  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost')
    if (!url.pathname.startsWith(bucket) || !request.headers.authorization?.includes('/auto/s3/aws4_request')) {
      response.writeHead(400).end()
      return
    }
    const key = decodeURIComponent(url.pathname.slice(bucket.length))
    if (request.method === 'GET') {
      const bytes = objects.get(key)
      if (bytes) response.writeHead(200, { 'content-length': bytes.length }).end(bytes)
      else response.writeHead(404, { 'content-type': 'application/xml' })
        .end('<Error><Code>NoSuchKey</Code></Error>')
      return
    }
    if (request.method !== 'PUT' || request.headers['if-none-match'] !== '*' ||
        request.headers['content-type'] !== 'application/pdf') {
      response.writeHead(400).end()
      return
    }
    try {
      const chunks: Buffer[] = []
      for await (const data of request) chunks.push(data)
      puts.push(key)
      if (rejectWrites) {
        response.writeHead(503, { 'content-type': 'application/xml' })
          .end('<Error><Code>ServiceUnavailable</Code></Error>')
        return
      }
      const racingObject = racedObjects.get(key)
      if (racingObject) {
        objects.set(key, racingObject)
        racedObjects.delete(key)
      }
      if (objects.has(key)) {
        response.writeHead(412).end()
        return
      }
      objects.set(key, Buffer.concat(chunks))
      response.writeHead(200).end()
    } catch {
      response.writeHead(500).end()
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Endereço do S3 fictício ausente')
  const remote = r2Archive({
    endpoint: 'http://127.0.0.1:' + address.port,
    bucket: 'iakilab-backups', accessKeyId: 'synthetic-key', secretAccessKey: 'synthetic-secret',
  })
  return {
    remote, objects, racedObjects, puts,
    failWrites(value: boolean) { rejectWrites = value },
    close() {
      return new Promise<void>((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve())
        server.closeAllConnections()
      })
    },
  }
}

it('mantém a configuração do arquivamento incompleto sem expor credenciais ou impedir a API', () => {
  for (const [key, value] of Object.entries({
    APP_ENV: 'homologation', DATABASE_URL: 'postgresql://localhost/iakilab',
    JWT_SECRET: 'synthetic-test-only-archive-'.repeat(3), WEB_ORIGINS: 'https://example.test', COOKIE_SECURE: 'true',
    DOCUMENT_ARCHIVE_ENABLED: 'true', R2_ENDPOINT: 'invalid', R2_ACCESS_KEY_ID: 'test', R2_SECRET_ACCESS_KEY: 'test',
  })) vi.stubEnv(key, value)
  try {
    expect(loadConfig({ tolerateInvalidA1: true }).documentArchive).toEqual({ prefix: 'acervo' })
    vi.stubEnv('DOCUMENT_ARCHIVE_ENABLED', 'false')
    expect(loadConfig({ tolerateInvalidA1: true }).documentArchive).toBeUndefined()
  } finally {
    vi.unstubAllEnvs()
  }
})

it('confere os bytes remotos, concilia uma cópia existente e preserva uma chave em conflito', async () => {
  const { remote, objects } = externalStorage()
  const bytes = Buffer.from('%PDF-1.7 fictício')
  const file = { storageKey: 'local', objectKey: 'external', sha256: digest(bytes), byteLength: bytes.length }
  const local = { read: vi.fn(async () => bytes) }
  await copyToArchive(local, remote, file)
  expect(remote.read).toHaveBeenCalledTimes(2)
  await copyToArchive(local, remote, file)
  expect(remote.create).toHaveBeenCalledTimes(1)
  expect(local.read).toHaveBeenCalledTimes(1)
  const different = Buffer.alloc(bytes.length)
  objects.set(file.objectKey, different)
  await expect(copyToArchive(local, remote, file)).rejects.toThrow()
  expect(objects.get(file.objectKey)).toEqual(different)
  expect(remote.create).toHaveBeenCalledTimes(1)
})

it('só confirma a cópia após ler e conferir o conteúdo enviado', async () => {
  const { remote, objects } = externalStorage()
  const bytes = Buffer.from('%PDF-1.7 fictício')
  const file = { storageKey: 'local', objectKey: 'external', sha256: digest(bytes), byteLength: bytes.length }
  remote.create.mockImplementationOnce(async key => { objects.set(key, Buffer.alloc(bytes.length, 1)) })
  await expect(copyToArchive({ read: async () => bytes }, remote, file)).rejects.toBeInstanceOf(ArchiveConflict)
  expect(remote.read).toHaveBeenCalledTimes(2)
})

async function syntheticSigner(directory: string, python: string) {
  const openssl = (...args: string[]) => execFileSync('openssl', args, { cwd: directory, stdio: 'ignore' })
  await writeFile(join(directory, 'password'), 'synthetic-only', { mode: 0o600 })
  await writeFile(join(directory, 'signer.ext'), 'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,nonRepudiation\n')
  openssl('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-subj', '/CN=IAkiLab Test CA',
    '-days', '2', '-keyout', 'root.key', '-out', 'root.pem', '-addext', 'basicConstraints=critical,CA:TRUE')
  openssl('req', '-new', '-newkey', 'rsa:2048', '-nodes', '-subj', '/CN=IAkiLab Synthetic A1',
    '-keyout', 'signer.key', '-out', 'signer.csr')
  openssl('x509', '-req', '-in', 'signer.csr', '-CA', 'root.pem', '-CAkey', 'root.key', '-CAcreateserial',
    '-days', '2', '-extfile', 'signer.ext', '-out', 'signer.pem')
  openssl('pkcs12', '-export', '-inkey', 'signer.key', '-in', 'signer.pem', '-certfile', 'root.pem',
    '-out', 'signer.p12', '-passout', 'file:password')
  return new PdfA1({
    python, trustRoot: join(directory, 'root.pem'),
    certificate: join(directory, 'signer.p12'), passwordFile: join(directory, 'password'),
  })
}

const python = process.env.A1_ARCHIVE_TEST_PYTHON
it.runIf(process.env.RUN_POSTGRES_TESTS === 'true' && Boolean(python))(
  'arquiva e recupera laudo, retificação e via oficial pelo cliente S3 com o volume indisponível',
  async () => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.pathname !== '/iakilab_test')
      throw new Error('Use um PostgreSQL local exclusivo iakilab_test')
    const db = new PrismaClient()
    const labs = [randomUUID(), randomUUID()]
    const lab = labs[0]
    const user = { id: randomUUID(), active: true, name: 'Admin fictício', email: 'archive@example.test',
      passwordHash: 'synthetic-only', globalRole: 'USER' as const }
    const actor: Actor = { laboratoryId: lab, user, role: 'ADMIN', sessionId: randomUUID() }
    const scope = { actor }
    const directory = await mkdtemp(join(tmpdir(), 'iakilab-document-test-'))
    const root = join(directory, 'pdfs')
    const local = new LocalPdfStorage(root)
    const secondary = await localS3()
    const { remote, objects, racedObjects, puts } = secondary
    const archive = new PrismaDocumentArchive(db)
    const recovery = archive.recoverableStorage(local, remote)
    const authRepo = new PrismaAuthRepository(db)
    const auth = new AuthService(authRepo)
    const orderRepo = new PrismaOfficialOrderRepository(db, 'acervo')
    const orders = new OfficialOrderUseCase(auth, orderRepo, local, recovery)
    const reports = new PrismaReportsRepository(db)
    const issuance = new PrismaReportIssuanceRepository(db, 'acervo')
    const profile = new GetLaboratoryProfileUseCase(auth, authRepo)
    const tasks = () => db.documentArchive.findMany({ where: { laboratoryId: lab } })
    const next = () => archive.processNext(local, remote)
    const report = () => db.report.create({ data: {
      laboratoryId: lab, identification: randomUUID(), customerName: 'Cliente fictício',
      kind: 'WATER', stage: 'VALIDATED', draftData: {},
    } })
    try {
      const signer = await syntheticSigner(directory, python!)
      await db.laboratory.createMany({ data: labs.map(id => ({ id, slug: id, name: 'Laboratório fictício' })) })
      const broken = await report()
      const failedIssue = new IssueReportUseCase(profile, reports, issuance, local, () => ({
        publicOrigin: 'https://example.test', signer: {
          signAndVerify: async () => { throw new AppError(502, 'REPORT_SIGNATURE_VERIFICATION_FAILED') },
        },
      }))
      await expect(failedIssue.execute(scope, broken.id, broken.revision)).rejects.toMatchObject({
        code: 'REPORT_SIGNATURE_VERIFICATION_FAILED',
      })
      expect(await tasks()).toHaveLength(0)

      const issue = new IssueReportUseCase(profile, reports, issuance, local, () => ({
        publicOrigin: 'https://example.test', signer,
      }), true)
      const draft = await report()
      const issued = await issue.execute(scope, draft.id, draft.revision)
      expect(issued.signatureStatus).toBe('VERIFIED')
      const signedTask = (await tasks())[0]
      const originalSigned = await local.read(signedTask.storageKey, signedTask.sha256, signedTask.byteLength)
      expect(signedTask.objectKey).toBe(`acervo/${lab}/laudos/${issued.id}/${signedTask.version}.pdf`)
      secondary.failWrites(true)
      await next()
      const failed = await db.documentArchive.findUniqueOrThrow({ where: { id: signedTask.id } })
      expect(failed).toMatchObject({ status: 'FAILED', failureCode: 'ARCHIVE_UNAVAILABLE', attempts: 1 })
      expect(failed.nextAttemptAt?.getTime()).toBeGreaterThan(Date.now())
      expect(await recovery.read(signedTask.storageKey, signedTask.sha256, signedTask.byteLength)).toEqual(originalSigned)
      const failedPuts = puts.length
      await next()
      expect(puts).toHaveLength(failedPuts)
      secondary.failWrites(false)
      await db.documentArchive.update({ where: { id: signedTask.id }, data: { nextAttemptAt: new Date(0) } })
      await next()
      expect(puts).toHaveLength(failedPuts + 1)
      expect(await archive.status(lab, signedTask.storageKey)).toMatchObject({ status: 'ARCHIVED' })

      const order = await db.serviceOrder.create({ data: { number: '000003', laboratoryId: lab } })
      await expect(orders.execute(scope, order.id, { action: 'publish', previous: 0 }))
        .rejects.toMatchObject({ code: 'OFFICIAL_ORDER_NOT_CLOSED' })
      await db.serviceOrder.update({ where: { id: order.id }, data: { operationalClosedAt: new Date() } })
      await expect(orders.execute(scope, order.id, { action: 'publish', previous: 0 })).resolves.toEqual({ version: 1 })
      const originalOrder = await orders.execute(scope, order.id, { action: 'download', version: 1 })
      expect(await orders.execute(scope, order.id, { action: 'download', version: 1 })).toEqual(originalOrder)
      expect(await orders.execute(scope, order.id, { action: 'list' })).toHaveLength(1)
      const orderTask = (await tasks()).find(row => row.kind === 'SERVICE_ORDER' && row.version === 1)!
      expect(orderTask.objectKey).toBe(`acervo/${lab}/ordens-de-servico/${order.id}/1.pdf`)
      // O upload foi concluído, mas o processo terminou antes de salvar a confirmação.
      await remote.create(orderTask.objectKey, originalOrder)
      await db.documentArchive.update({ where: { id: orderTask.id }, data: {
        leaseToken: randomUUID(), leaseUntil: new Date(0),
      } })
      const putsBeforeRestart = puts.length
      const restarted = new PrismaDocumentArchive(db)
      await Promise.all([restarted.processNext(local, remote), next()])
      expect(puts).toHaveLength(putsBeforeRestart)
      expect(await archive.status(lab, orderTask.storageKey)).toMatchObject({ status: 'ARCHIVED' })

      const publication = await Promise.allSettled([
        orders.execute(scope, order.id, { action: 'publish', previous: 1 }),
        orders.execute(scope, order.id, { action: 'publish', previous: 1 }),
      ])
      expect(publication.filter(result => result.status === 'fulfilled')).toHaveLength(1)
      expect(publication.filter(result => result.status === 'rejected')).toHaveLength(1)
      const conflict = (await tasks()).find(row => row.kind === 'SERVICE_ORDER' && row.version === 2)!
      const conflictingBytes = Buffer.alloc(conflict.byteLength, 1)
      // Simula uma escrita concorrente entre o GET inicial e o PUT condicional.
      racedObjects.set(conflict.objectKey, conflictingBytes)
      await next()
      expect(await db.documentArchive.findUnique({ where: { id: conflict.id } })).toMatchObject({
        status: 'FAILED', failureCode: 'OBJECT_CONFLICT', nextAttemptAt: null,
      })
      expect(objects.get(conflict.objectKey)).toEqual(conflictingBytes)

      const rectification = await new StartRectificationUseCase(auth, reports, issuance, true)
        .execute(scope, draft.id, 'Retificação fictícia')
      const reviewed = await db.report.update({ where: { id: rectification.id }, data: { stage: 'VALIDATED' } })
      const corrected = await issue.execute(scope, reviewed.id, reviewed.revision)
      expect(corrected.publicCode).not.toBe(issued.publicCode)
      await next()
      const rectifiedTask = (await tasks()).find(row => row.documentId === rectification.id)!
      expect(rectifiedTask.objectKey).toBe(`acervo/${lab}/laudos/${corrected.id}/${rectifiedTask.version}.pdf`)
      const originalRectified = await local.read(rectifiedTask.storageKey, rectifiedTask.sha256, rectifiedTask.byteLength)
      expect(rectifiedTask.status).toBe('ARCHIVED')
      expect((await tasks()).filter(row => row.status === 'ARCHIVED')).toHaveLength(3)

      await expect(orders.execute({ actor: { ...actor, laboratoryId: labs[1] } }, order.id,
        { action: 'download', version: 1 })).rejects.toMatchObject({ status: 404 })
      await expect(orders.execute({ actor, laboratoryId: labs[1] }, order.id,
        { action: 'list' })).rejects.toMatchObject({ status: 403 })

      await rename(root, join(directory, 'volume-indisponivel'))
      await expect(local.read(signedTask.storageKey, signedTask.sha256, signedTask.byteLength)).rejects.toMatchObject({ status: 404 })
      const zip = await makeExportLaboratoryReports(reports, recovery).execute(
        { ...actor, role:'SUPER_ADMIN', laboratoryId:null }, lab, undefined, new AbortController().signal,
      )
      const chunks: Buffer[] = []
      for await (const chunk of zip.stream) chunks.push(chunk)
      const archiveBytes = Buffer.concat(chunks)
      expect(archiveBytes.includes(originalSigned)).toBe(true)
      expect(archiveBytes.includes(originalRectified)).toBe(true)
      expect(archiveBytes.includes(originalOrder)).toBe(false)
      await expect(recovery.read(signedTask.storageKey, signedTask.sha256, signedTask.byteLength, randomUUID()))
        .rejects.toMatchObject({ status: 404 })
      const publicDownload = new DownloadPublicReportUseCase(issuance, recovery)
      const restoredSigned = await publicDownload.execute(issued.publicCode!)
      const restoredOrder = await orders.execute(scope, order.id, { action: 'download', version: 1 })
      expect(digest(restoredSigned)).toBe(digest(originalSigned))
      expect(digest(restoredOrder)).toBe(digest(originalOrder))
      expect(digest(restoredOrder)).toBe(orderTask.sha256)
      expect(restoredSigned).toEqual(originalSigned)
      expect(restoredOrder).toEqual(originalOrder)
      await signer.verify(restoredSigned)
      const restoredRectified = await publicDownload.execute(corrected.publicCode!)
      expect(restoredRectified).toEqual(originalRectified)
      expect(digest(restoredRectified)).toBe(rectifiedTask.sha256)
      await signer.verify(restoredRectified)
      const publicReport = new GetPublicReportUseCase(issuance, recovery)
      expect((await publicReport.execute(issued.publicCode!)).metadata).toMatchObject({
        documentStatus: 'SUPERSEDED', currentCode: corrected.publicCode,
      })
      expect((await publicReport.execute(corrected.publicCode!)).metadata).toMatchObject({
        documentStatus: 'CURRENT',
      })
      console.info('SHA-256 retificação fictícia', digest(restoredRectified), 'assinatura A1 válida')
      console.info('SHA-256 laudo fictício', digest(restoredSigned), 'assinatura A1 válida')
      console.info('SHA-256 via oficial fictícia', digest(restoredOrder))
    } finally {
      await secondary.close()
      await db.documentArchive.deleteMany({ where: { laboratoryId: lab } })
      await db.officialOrderPdf.deleteMany({ where: { laboratoryId: lab } })
      await db.reportEvent.deleteMany({ where: { laboratoryId: lab } })
      await db.reportFile.deleteMany({ where: { laboratoryId: lab } })
      await db.reportVersion.deleteMany({ where: { laboratoryId: lab } })
      await db.report.deleteMany({ where: { laboratoryId: lab, rectifiesId: { not: null } } })
      await db.report.deleteMany({ where: { laboratoryId: lab } })
      await db.serviceOrder.deleteMany({ where: { laboratoryId: lab } })
      await db.laboratory.deleteMany({ where: { id: { in: labs } } })
      await db.$disconnect()
      await rm(directory, { recursive: true, force: true })
    }
  }, 120_000,
)
