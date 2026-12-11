import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { expect, it, vi } from 'vitest'
import { loadConfig } from '../src/config.js'
import { AppError, type Actor } from '../src/domain.js'
import { digest } from '../src/lib/crypto.js'
import { copyToArchive, type ArchiveObjects } from '../src/lib/document-archive.js'
import { PdfA1 } from '../src/lib/pdf-a1.js'
import { LocalPdfStorage } from '../src/lib/pdf-storage.js'
import { PrismaAuthRepository } from '../src/repositories/prisma/prisma-auth-repository.js'
import { PrismaDocumentArchive } from '../src/repositories/prisma/prisma-document-archive.js'
import { PrismaOfficialOrderRepository } from '../src/repositories/prisma/prisma-official-order-repository.js'
import { PrismaReportIssuanceRepository } from '../src/repositories/prisma/prisma-report-issuance-repository.js'
import { PrismaReportsRepository } from '../src/repositories/prisma/prisma-reports-repository.js'
import { AuthService } from '../src/use-cases/auth/auth-service.js'
import { DownloadPublicReportUseCase } from '../src/use-cases/reports/download-public-report.js'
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
  'recupera o laudo A1 assinado e a via oficial sem o volume, com SHA-256 idêntico e assinatura válida',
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
    const { remote, objects } = externalStorage()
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
      remote.create.mockRejectedValueOnce(new Error('Falha temporária fictícia'))
      await next()
      expect(await archive.status(lab, signedTask.storageKey)).toMatchObject({ status: 'FAILED' })
      expect(await local.read(signedTask.storageKey, signedTask.sha256, signedTask.byteLength)).toEqual(originalSigned)
      await db.documentArchive.update({ where: { id: signedTask.id }, data: { nextAttemptAt: new Date(0) } })
      // Simula o objeto confirmado no serviço e o lease abandonado antes da confirmação no banco.
      await remote.create(signedTask.objectKey, originalSigned)
      await db.documentArchive.update({ where: { id: signedTask.id }, data: {
        leaseToken: randomUUID(), leaseUntil: new Date(0),
      } })
      const puts = remote.create.mock.calls.length
      await Promise.all([next(), next()])
      expect(remote.create).toHaveBeenCalledTimes(puts)
      expect(await archive.status(lab, signedTask.storageKey)).toMatchObject({ status: 'ARCHIVED' })

      const order = await db.serviceOrder.create({ data: { number: '000003', laboratoryId: lab } })
      await expect(orders.execute(scope, order.id, { action: 'publish', previous: 0 }))
        .rejects.toMatchObject({ code: 'OFFICIAL_ORDER_NOT_CLOSED' })
      await db.serviceOrder.update({ where: { id: order.id }, data: { operationalClosedAt: new Date() } })
      await expect(orders.execute(scope, order.id, { action: 'publish', previous: 0 })).resolves.toEqual({ version: 1 })
      const originalOrder = await orders.execute(scope, order.id, { action: 'download', version: 1 })
      expect(await orders.execute(scope, order.id, { action: 'download', version: 1 })).toEqual(originalOrder)
      expect(await orders.execute(scope, order.id, { action: 'list' })).toHaveLength(1)
      const publication = await Promise.allSettled([
        orders.execute(scope, order.id, { action: 'publish', previous: 1 }),
        orders.execute(scope, order.id, { action: 'publish', previous: 1 }),
      ])
      expect(publication.filter(result => result.status === 'fulfilled')).toHaveLength(1)
      expect(publication.filter(result => result.status === 'rejected')).toHaveLength(1)
      const orderTask = (await tasks()).find(row => row.kind === 'SERVICE_ORDER' && row.version === 1)!
      const conflict = (await tasks()).find(row => row.kind === 'SERVICE_ORDER' && row.version === 2)!
      const conflictingBytes = Buffer.alloc(conflict.byteLength, 1)
      objects.set(conflict.objectKey, conflictingBytes)
      await next()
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
      expect(rectifiedTask.objectKey).not.toBe(signedTask.objectKey)
      expect(rectifiedTask.status).toBe('ARCHIVED')
      expect((await tasks()).filter(row => row.status === 'ARCHIVED')).toHaveLength(3)

      await expect(orders.execute({ actor: { ...actor, laboratoryId: labs[1] } }, order.id,
        { action: 'download', version: 1 })).rejects.toMatchObject({ status: 404 })
      await expect(orders.execute({ actor, laboratoryId: labs[1] }, order.id,
        { action: 'list' })).rejects.toMatchObject({ status: 403 })

      await rename(root, join(directory, 'volume-indisponivel'))
      await expect(local.read(signedTask.storageKey, signedTask.sha256, signedTask.byteLength)).rejects.toMatchObject({ status: 404 })
      const publicDownload = new DownloadPublicReportUseCase(issuance, recovery)
      const restoredSigned = await publicDownload.execute(issued.publicCode!)
      const restoredOrder = await orders.execute(scope, order.id, { action: 'download', version: 1 })
      expect(digest(restoredSigned)).toBe(digest(originalSigned))
      expect(digest(restoredOrder)).toBe(digest(originalOrder))
      expect(digest(restoredOrder)).toBe(orderTask.sha256)
      expect(restoredSigned).toEqual(originalSigned)
      expect(restoredOrder).toEqual(originalOrder)
      await signer.verify(restoredSigned)
      await signer.verify(await publicDownload.execute(corrected.publicCode!))
      console.info('SHA-256 laudo fictício', digest(restoredSigned), 'assinatura A1 válida')
      console.info('SHA-256 via oficial fictícia', digest(restoredOrder))
    } finally {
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
