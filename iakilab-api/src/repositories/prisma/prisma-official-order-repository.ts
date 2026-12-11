import type { PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import type { OfficialOrderRepository } from './Iprisma/official-order-repository.js'
import { enqueueArchive } from './prisma-document-archive.js'

export class PrismaOfficialOrderRepository implements OfficialOrderRepository {
  constructor(private db: PrismaClient, private archivePrefix?: string) {}

  source(laboratoryId: string, orderId: string) {
    return this.db.serviceOrder.findUnique({
      where: { laboratoryId_id: { laboratoryId, id: orderId } },
      select: {
        number: true, operationalClosedAt: true, requestedService: true, internalUnit: true,
        laboratory: { select: { name: true } }, client: { select: { name: true } },
        samples: { where: { active: true }, orderBy: { identification: 'asc' }, select: { identification: true, type: true } },
      },
    })
  }

  async versions(laboratoryId: string, orderId: string) {
    const [versions, jobs] = await Promise.all([
      this.db.officialOrderPdf.findMany({ where: { laboratoryId, orderId }, orderBy: { version: 'desc' }, select: { version: true, createdAt: true } }),
      this.db.documentArchive.findMany({
        where: { laboratoryId, kind: 'SERVICE_ORDER', documentId: orderId },
        select: { version: true, status: true, archivedAt: true },
      }),
    ])
    const byVersion = new Map(jobs.map(({ version, ...status }) => [version, status]))
    return versions.map(version => ({ ...version, archive: byVersion.get(version.version) ?? null }))
  }

  file(laboratoryId: string, orderId: string, version: number) {
    return this.db.officialOrderPdf.findUnique({
      where: { laboratoryId_orderId_version: { laboratoryId, orderId, version } },
      select: { storageKey: true, sha256: true, byteLength: true },
    })
  }

  async publish(laboratoryId: string, orderId: string, actorId: string, previous: number, file: Parameters<OfficialOrderRepository['publish']>[4]) {
    await this.db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "ServiceOrder" WHERE "laboratoryId" = ${laboratoryId}::uuid AND id = ${orderId}::uuid FOR UPDATE`
      const order = await tx.serviceOrder.findUnique({ where: { laboratoryId_id: { laboratoryId, id: orderId } } })
      if (!order) throw new AppError(404, 'RECORD_NOT_FOUND')
      if (!order.operationalClosedAt) throw new AppError(409, 'OFFICIAL_ORDER_NOT_CLOSED')
      const latest = await tx.officialOrderPdf.findFirst({ where: { laboratoryId, orderId }, orderBy: { version: 'desc' } })
      if ((latest?.version ?? 0) !== previous) throw new AppError(409, 'OFFICIAL_ORDER_VERSION_CHANGED')
      const version = previous + 1
      await tx.officialOrderPdf.create({ data: { ...file, laboratoryId, orderId, version, createdBy: actorId } })
      await enqueueArchive(tx, this.archivePrefix, { laboratoryId, kind: 'SERVICE_ORDER', documentId: orderId, version }, file)
    })
  }
}
