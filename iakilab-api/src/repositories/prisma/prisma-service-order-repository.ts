import { packageSchema } from '../../use-cases/bench/packages.js'
import { lockBenchSamples } from './lock-bench-samples.js'
import { Prisma, type PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import { receiveSample } from './prisma-samples-repository.js'
import { lockPreparation } from './collection-preparation-evaluation.js'
import { receiveCollectionBox } from './prisma-field-operations-repository.js'
import { collectedForServiceOrder } from '../../use-cases/service-orders/service-order-next-step.js'
import type { OrderCollectionCheckpoint, OrderReception, ServiceOrderData, ServiceOrderRepository } from './Iprisma/service-order-repository.js'

const orderClient = { select: { id: true, name: true } } as const
const orderReports = {
  select: {
    id: true,
    identification: true,
    stage: true,
    kind: true,
    draftData: true,
    versions: { orderBy: { number: 'desc' }, take: 1, select: { signatureStatus: true } },
  },
  orderBy: { identification: 'asc' },
} as const

const workflowBottles = { select: { stop: { select: { outcome: true } } } } as const

const orderRoute = {
  id: true, plannedDate: true, collector: true, name: true, dispatchedAt: true, boxReceipt: true,
  stops: { where: { outcome: null }, select: { id: true }, take: 1 },
} satisfies Prisma.CollectionRouteSelect

const stopLinkedToOrder = (id: string): Prisma.CollectionStopWhereInput => ({
  OR: [
    { serviceOrderId: id },
    { sample: { serviceOrderId: id } },
    { plannedBottles: { some: { sample: { serviceOrderId: id } } } },
  ],
})

const pendingEquipmentRelease: Prisma.CollectionStopWhereInput = {
  OR: [
    { outcome: null },
    { serviceOrder: { is: { operationalClosedAt: null } } },
    { sample: { serviceOrder: { is: { operationalClosedAt: null } } } },
    { plannedBottles: { some: { sample: { serviceOrder: { is: { operationalClosedAt: null } } } } } },
  ],
}

export class PrismaServiceOrderRepository implements ServiceOrderRepository {
  constructor(private db: PrismaClient) {}

  listOrders(laboratoryId: string) {
    return this.db.serviceOrder.findMany({
      where: { laboratoryId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        client: orderClient,
        samples: { where: { active: true }, select: { id: true, type: true, active: true, inspectionDecision: true, analysisResult: true,recollectionResolvedAt:true, collectedAt:true, collectionBottles:workflowBottles, collectionStops:{select:{outcome:true}} } },
        reports: orderReports,
      },
    })
  }

  order(laboratoryId: string, id: string) {
    return this.db.serviceOrder.findUnique({
      where: { laboratoryId_id: { laboratoryId, id } },
      include: {
        client: { select: { ...orderClient.select, document: true, email: true, phone: true, address: true } },
        laboratory: { select: { name: true, slug: true, document: true, phone: true, street: true, city: true, postalCode: true, avatarUrl: true } },
        samples: { orderBy: { identification: 'asc' }, include:{collectionBottles:{
          select:{collected:true,stop:{select:{id:true,locality:true,location:true,outcome:true,
            route:{select:orderRoute}}}}
        },collectionStops:{select:{id:true,location:true,locality:true,outcome:true,route:{select:orderRoute}}},
          benchAssays: { select:{id:true,method:{select:{definition:true}},records:{orderBy:{revision:'desc'},take:1,select:{stage:true}}} },
          soilAnalyses: {
            where: { OR: [{ kind: 'SOIL' }, { stage: 'APPROVED' }] }, orderBy: { version: 'desc' }, take: 1,
            select: { kind: true, stage: true, calculation: true, version: true, revision: true },
          },
        } },
        collectionStops: {
          orderBy: [{ route: { plannedDate: 'asc' } }, { routeId: 'asc' }],
          select: { id: true, location: true, locality: true, outcome: true, route: { select: orderRoute } },
        },
        reports: { ...orderReports, select: { ...orderReports.select,
          events: { where: { action: { in: ['RETURNED', 'SUBMITTED', 'VALIDATED'] } },
            orderBy: { revision: 'desc' }, take: 1, select: { action: true, reason: true } },
        } },
      },
    })
  }

  createOrder(laboratoryId: string, data: ServiceOrderData) {
    return this.db.$transaction(async (tx) => {
      if (data.contractedPackageId) {
        const pack = await tx.benchPackage.findFirst({where:{laboratoryId,id:data.contractedPackageId}})
        if(!pack)throw new AppError(422,'BENCH_PACKAGE_INVALID')
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${pack.familyId},0))`
        const newer=await tx.benchPackage.findFirst({where:{laboratoryId,familyId:pack.familyId,version:{gt:pack.version}}})
        const {validFrom,validUntil,items}=packageSchema.parse(pack.definition)
        const today=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})
        const ids=items.flatMap(i=>i.methodId?[i.methodId]:[])
        const approved=await tx.benchMethod.count({where:{laboratoryId,id:{in:ids},stage:'APPROVED'}})
        if(newer||!items.some(i=>i.required)||ids.length!==items.length||approved!==ids.length||
          (validFrom&&today<validFrom)||(validUntil&&today>validUntil))
          throw new AppError(422,'BENCH_PACKAGE_INVALID')
      }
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

  async confirmCollection(laboratoryId: string, id: string, checkpoint: OrderCollectionCheckpoint, routeIds: string[]) {
    await this.db.$transaction(async tx => {
      const [order] = await tx.$queryRaw<{sampleOrigin: string; operationalClosedAt: Date | null}[]>`
        SELECT "sampleOrigin", "operationalClosedAt" FROM "ServiceOrder"
        WHERE "laboratoryId"=${laboratoryId}::uuid AND id=${id}::uuid FOR UPDATE`
      if (!order) throw new AppError(404, 'RECORD_NOT_FOUND')
      if (order.operationalClosedAt || order.sampleOrigin !== 'OWN_COLLECTION')
        throw new AppError(409, 'ORDER_PLANNING_UNAVAILABLE')
      const routes = await tx.collectionRoute.findMany({
        where: { laboratoryId, stops: { some: { OR: [
          { serviceOrderId: id }, { plannedBottles: { some: { sample: { serviceOrderId: id } } } },
        ] } } },
        select: { id: true, dispatchedAt: true },
      })
      if (routes.length !== routeIds.length || routes.some(route => !routeIds.includes(route.id)))
        throw new AppError(409, 'ORDER_ROUTES_CHANGED')
      if (checkpoint === 'printing' && routes.some(route => !route.dispatchedAt))
        throw new AppError(409, 'ORDER_DISPATCH_PENDING')
      const now = new Date()
      await tx.serviceOrder.update({
        where: { laboratoryId_id: { laboratoryId, id } },
        data: checkpoint === 'planning' ? { collectionPlanConfirmedAt: now } : { collectionDocumentsPrintedAt: now },
      })
    })
  }

  async receiveOrder(laboratoryId: string, id: string, input: OrderReception, actor: { id: string; name: string }) {
    await this.db.$transaction(async tx => {
      if (input.close) await lockPreparation(tx, laboratoryId)
      await tx.$queryRaw`SELECT id FROM "ServiceOrder" WHERE "laboratoryId"=${laboratoryId}::uuid AND id=${id}::uuid FOR UPDATE`
      const order = await tx.serviceOrder.findUnique({
        where: { laboratoryId_id: { laboratoryId, id } },
        include: { samples: { where: { active: true }, include: {
          collectionStops: { select: { outcome: true } },
          collectionBottles: { include: { stop: { select: {
            outcome: true, routeId: true, route: { select: { boxReceipt: true } },
          } } } },
        } } },
      })
      if (!order) throw new AppError(404, 'RECORD_NOT_FOUND')
      if (order.operationalClosedAt) throw new AppError(409, 'ORDER_ALREADY_CLOSED')
      if (order.sampleOrigin === 'OWN_COLLECTION' && !order.collectionDocumentsPrintedAt)
        throw new AppError(409, 'ORDER_PRINTING_REQUIRED')
      const samples = order.samples.filter(collectedForServiceOrder)
      const pending = new Set(samples.filter(sample => !sample.inspectionDecision).map(sample => sample.id))
      const routes = new Set(samples.flatMap(sample => sample.collectionBottles
        .filter(row => row.collected && !row.stop.route.boxReceipt).map(row => row.stop.routeId)))
      if (input.samples.length !== pending.size || input.samples.some(row => !pending.delete(row.sampleId)) ||
          input.boxes.length !== routes.size || input.boxes.some(row => !routes.delete(row.routeId))) {
        throw new AppError(409, 'ORDER_RECEPTION_CHANGED')
      }
      if (order.samples.some(sample => sample.collectionStops.some(stop => stop.outcome === null) ||
        sample.collectionBottles.some(({ stop }) => stop.outcome === null))) {
        throw new AppError(409, 'ORDER_COLLECTION_PENDING')
      }
      if (!samples.length && !order.samples.some(sample => sample.collectionBottles.length || sample.collectionStops.length)) throw new AppError(409, 'ORDER_RECEPTION_EMPTY')
      for (const row of input.boxes) await receiveCollectionBox(tx, laboratoryId, row.routeId, row.receipt, actor)
      for (const row of input.samples) {
        const saved = await receiveSample(tx, laboratoryId, row.sampleId, {
          action: 'receive', inspection: row.inspection, userId: actor.id, userName: actor.name,
        })
        if (!saved) throw new AppError(409, 'ORDER_RECEPTION_CHANGED')
      }
      const now = new Date()
      if (order.sampleOrigin === 'OWN_COLLECTION') {
        await tx.collectionRoute.updateMany({
          where: {
            laboratoryId, dispatchedAt: { not: null }, completedAt: null,
            stops: { some: stopLinkedToOrder(id), every: { outcome: { not: null } } },
            OR: [
              { boxReceipt: { not: Prisma.DbNull } },
              { stops: { none: { plannedBottles: { some: { collected: true } } } } },
            ],
          },
          data: { completedAt: now },
        })
      }
      if (input.close) {
        await tx.serviceOrder.update({
          where: { laboratoryId_id: { laboratoryId, id } },
          data: { operationalClosedAt: now, visitCompletedAt: order.visitCompletedAt ?? now },
        })
        await tx.fieldDeviceAllocation.updateMany({
          where: {
            laboratoryId, returnedAt: null,
            route: {
              laboratoryId, completedAt: { not: null },
              stops: { some: stopLinkedToOrder(id), none: pendingEquipmentRelease },
            },
          },
          data: { returnedAt: now, returnedBy: actor.name, returnCondition: 'Liberação automática após encerramento da OS' },
        })
      }
    })
  }

  async completeVisit(laboratoryId: string, id: string) {
    await this.db.serviceOrder.updateMany({
      where: { laboratoryId, id, visitCompletedAt: null },
      data: { visitCompletedAt: new Date() },
    })
  }

  async attachSample(laboratoryId: string, orderId: string, id: string) {
    return this.changeSampleLink(laboratoryId, orderId, id, true)
  }

  async detachSample(laboratoryId: string, orderId: string, id: string) {
    return this.changeSampleLink(laboratoryId, orderId, id, false)
  }

  private changeSampleLink(laboratoryId: string, orderId: string, id: string, attach: boolean) {
    return this.db.$transaction(async tx => {
      const [order] = await tx.$queryRaw<{ operationalClosedAt: Date | null; sampleOrigin: string | null }[]>`
        SELECT "operationalClosedAt", "sampleOrigin" FROM "ServiceOrder"
        WHERE "laboratoryId"=${laboratoryId}::uuid AND id=${orderId}::uuid FOR UPDATE`
      if (!order) return false
      if (order.operationalClosedAt) throw new AppError(409, 'ORDER_ALREADY_CLOSED')
      if (!attach) {
        await lockBenchSamples(tx,laboratoryId,[id])
        if (await tx.benchAssay.count({where:{laboratoryId,sampleId:id,sample:{serviceOrderId:orderId}}}))
          throw new AppError(409,'BENCH_SAMPLE_LINKED')
      }
      const where: Prisma.SampleWhereInput = attach
        ? { active: true, collectedAt: { not: null }, OR: [{ serviceOrderId: null }, { serviceOrderId: orderId }] }
        : { serviceOrderId: orderId }
      const result = await tx.sample.updateMany({
        where: { ...where, laboratoryId, id },
        data: { serviceOrderId: attach ? orderId : null },
      })
      if (result.count && order.sampleOrigin === 'OWN_COLLECTION') {
        await tx.serviceOrder.update({
          where: { laboratoryId_id: { laboratoryId, id: orderId } },
          data: { collectionPlanConfirmedAt: null, collectionDocumentsPrintedAt: null },
        })
      }
      return result.count === 1
    })
  }

  async attachReport(laboratoryId: string, orderId: string, id: string) {
    const result = await this.db.report.updateMany({
      where: { laboratoryId, id, OR: [{ serviceOrderId: null }, { serviceOrderId: orderId }] },
      data: { serviceOrderId: orderId },
    })
    return result.count === 1
  }
}
