import { Prisma, type PrismaClient } from '@prisma/client'
import type { ServiceOrderData, ServiceOrderRepository } from './Iprisma/service-order-repository.js'

const orderClient = { select: { id: true, name: true } } as const
const orderReports = {
  select: {
    id: true,
    identification: true,
    stage: true,
    versions: { orderBy: { number: 'desc' }, take: 1, select: { signatureStatus: true } },
  },
  orderBy: { identification: 'asc' },
} as const

const workflowBottles = { select: { stop: { select: { outcome: true } } } } as const

const orderRoute = {
  id: true, plannedDate: true, collector: true, name: true, dispatchedAt: true,
  stops: { where: { outcome: null }, select: { id: true }, take: 1 },
} satisfies Prisma.CollectionRouteSelect

export class PrismaServiceOrderRepository implements ServiceOrderRepository {
  constructor(private db: PrismaClient) {}

  listOrders(laboratoryId: string) {
    return this.db.serviceOrder.findMany({
      where: { laboratoryId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        client: orderClient,
        samples: { where: { active: true }, select: { active: true, inspectionDecision: true, analysisResult: true,recollectionResolvedAt:true, collectedAt:true, collectionBottles:workflowBottles, collectionStops:{select:{outcome:true}} } },
        reports: orderReports,
      },
    })
  }

  order(laboratoryId: string, id: string) {
    return this.db.serviceOrder.findUnique({
      where: { laboratoryId_id: { laboratoryId, id } },
      include: {
        client: orderClient,
        samples: { orderBy: { identification: 'asc' }, include:{collectionBottles:{
          select:{collected:true,stop:{select:{locality:true,location:true,outcome:true,
            route:{select:orderRoute}}}}
        },collectionStops:{select:{location:true,locality:true,outcome:true,route:{select:orderRoute}}}} },
        collectionStops: {
          orderBy: [{ route: { plannedDate: 'asc' } }, { routeId: 'asc' }],
          select: { route: { select: orderRoute } },
        },
        reports: orderReports,
      },
    })
  }

  createOrder(laboratoryId: string, data: ServiceOrderData) {
    return this.db.$transaction(async (tx) => {
      if (data.clientId) {
        const client = await tx.client.findUnique({
          where: { laboratoryId_id: { laboratoryId, id: data.clientId }, active: true },
          select: { id: true },
        })
        if (!client) return null
      }
      // Serialize manual and automatic numbering in this laboratory until the insert commits.
      await tx.$queryRaw`
        SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${'iakilab:service-order:' + laboratoryId}, 0))
      `
      let number = data.number
      if (number === undefined) {
        const [sequence] = await tx.$queryRaw<{ lastNumber: string }[]>`
          SELECT COALESCE(MAX(CASE WHEN "number" ~ '^[0-9]+$' THEN "number"::numeric END), 0)::text AS "lastNumber"
          FROM "ServiceOrder"
          WHERE "laboratoryId" = ${laboratoryId}::uuid
        `
        number = (BigInt(sequence.lastNumber) + 1n).toString().padStart(6, '0')
      }
      return tx.serviceOrder.create({ data: { ...data, laboratoryId, number } })
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted })
  }

  async completeVisit(laboratoryId: string, id: string) {
    await this.db.serviceOrder.updateMany({
      where: { laboratoryId, id, visitCompletedAt: null },
      data: { visitCompletedAt: new Date() },
    })
  }

  async attachSample(laboratoryId: string, orderId: string, id: string) {
    const result = await this.db.sample.updateMany({
      where: {
        laboratoryId,
        id,
        active: true,
        collectedAt: { not: null },
        OR: [{ serviceOrderId: null }, { serviceOrderId: orderId }],
      },
      data: { serviceOrderId: orderId },
    })
    return result.count === 1
  }

  async detachSample(laboratoryId: string, orderId: string, id: string) {
    const result = await this.db.sample.updateMany({
      where: { laboratoryId, id, serviceOrderId: orderId },
      data: { serviceOrderId: null },
    })
    return result.count === 1
  }

  async attachReport(laboratoryId: string, orderId: string, id: string) {
    const result = await this.db.report.updateMany({
      where: { laboratoryId, id, OR: [{ serviceOrderId: null }, { serviceOrderId: orderId }] },
      data: { serviceOrderId: orderId },
    })
    return result.count === 1
  }
}
