import { randomUUID } from 'node:crypto'
import type { DocumentArchiveKind, Prisma, PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import { ArchiveConflict, copyToArchive, verifiedArchiveBytes, type ArchiveFile, type ArchiveObjects } from '../../lib/document-archive.js'
import type { PdfStorage } from '../../lib/pdf-storage.js'
import type { ArchiveStatusReader } from './Iprisma/archive-status-reader.js'

type File = Omit<ArchiveFile, 'objectKey'>
const projection = { status: true, archivedAt: true } as const

export async function enqueueArchive(
  tx: Prisma.TransactionClient, prefix: string | undefined,
  document: { laboratoryId: string; kind: DocumentArchiveKind; documentId: string; version: number },
  file: File,
) {
  if (!prefix) return
  const { laboratoryId, kind, documentId, version } = document
  const group = kind === 'REPORT' ? 'laudos' : 'ordens-de-servico'
  await tx.documentArchive.create({ data: {
    ...document, storageKey: file.storageKey, sha256: file.sha256, byteLength: file.byteLength,
    objectKey: [prefix, laboratoryId, group, documentId, version + '.pdf'].join('/'),
  } })
}

export class PrismaDocumentArchive implements ArchiveStatusReader {
  constructor(private db: PrismaClient) {}

  status(laboratoryId: string, storageKey: string) {
    return this.db.documentArchive.findFirst({ where: { laboratoryId, storageKey }, select: projection })
  }

  recoverableStorage(local: PdfStorage, remote: ArchiveObjects): PdfStorage {
    return {
      read: async (storageKey, sha256, byteLength, reportLaboratoryId) => {
        try {
          return await local.read(storageKey, sha256, byteLength)
        } catch (error) {
          if (!(error instanceof AppError && ['PDF_NOT_FOUND', 'PDF_INTEGRITY_FAILURE'].includes(error.code))) throw error
          const task = await this.db.documentArchive.findFirst({
            where: {
              storageKey, sha256, byteLength, status: 'ARCHIVED',
              ...(reportLaboratoryId ? { laboratoryId: reportLaboratoryId, kind: 'REPORT' as const } : {}),
            },
          })
          if (!task) throw error
          const bytes = await remote.read(task.objectKey, byteLength).catch(error => {
            if (error instanceof ArchiveConflict) throw new AppError(409, 'PDF_INTEGRITY_FAILURE')
            throw new AppError(503, 'PDF_ARCHIVE_UNAVAILABLE')
          })
          if (!verifiedArchiveBytes(bytes, task) || !bytes) throw new AppError(409, 'PDF_INTEGRITY_FAILURE')
          return bytes
        }
      },
    }
  }

  async processNext(local: PdfStorage, remote: ArchiveObjects) {
    const now = new Date()
    const ready = { nextAttemptAt: { lte: now }, OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] }
    const task = await this.db.documentArchive.findFirst({ where: ready, orderBy: [{ nextAttemptAt: 'asc' }, { id: 'asc' }] })
    if (!task) return
    const leaseToken = randomUUID()
    const claim = await this.db.documentArchive.updateMany({
      where: { id: task.id, ...ready },
      data: { leaseToken, leaseUntil: new Date(now.getTime() + 120_000), attempts: { increment: 1 } },
    })
    if (!claim.count) return
    let failureCode: string | undefined
    try {
      await copyToArchive(local, remote, task)
    } catch (error) {
      failureCode = error instanceof ArchiveConflict ? 'OBJECT_CONFLICT' :
        error instanceof AppError ? error.code : 'ARCHIVE_UNAVAILABLE'
    }
    const completedAt = new Date()
    const delay = Math.min(3_600_000, 30_000 * 2 ** Math.min(task.attempts, 7))
    await this.db.documentArchive.updateMany({
      where: { id: task.id, leaseToken },
      data: {
        leaseToken: null, leaseUntil: null, failureCode: failureCode ?? null,
        status: failureCode ? 'FAILED' : 'ARCHIVED',
        nextAttemptAt: failureCode && failureCode !== 'OBJECT_CONFLICT' ? new Date(completedAt.getTime() + delay) : null,
        archivedAt: failureCode ? null : completedAt,
      },
    })
  }
}
