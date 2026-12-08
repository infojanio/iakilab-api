import { preparationInput } from '../../lib/collection-preparation-input.js'
import { evaluatePreparation, lockPreparation, snapshotJson } from './collection-preparation-evaluation.js'
import type { Preparation } from '../../lib/collection-preparation-input.js'
import type { CollectionOutcome, Prisma, PrismaClient, Sample } from '@prisma/client'
import { collectionCollector } from './prisma-collection-planning-repository.js'
import { AppError, DispatchBlocked } from '../../domain.js'
import type {
  CollectionActor, CollectionRoutesRepository, DispatchItems, PlannedStop, RoutePlan,
} from './Iprisma/collection-routes-repository.js'

function eligibleSamples(laboratoryId: string): Prisma.SampleWhereInput {
  return {
    laboratoryId, active: true, collectedAt: { not: null }, inspectionDecision: null, collectionStops: { none: {} }, collectionBottles: { none: {} },
    serviceOrder: { sampleOrigin: 'OWN_COLLECTION' },
  }
}

function sampleLocation(sample: Pick<Sample, 'collectionPoint' | 'property' | 'plot' | 'depth'>) {
  return sample.collectionPoint || [sample.property, sample.plot, sample.depth].filter(Boolean).join(' · ')
}

export class PrismaCollectionRoutesRepository implements CollectionRoutesRepository {
  constructor(private db: PrismaClient) {}

  list(laboratoryId: string, start: Date, end: Date) {
    return this.db.collectionRoute.findMany({
      where: { laboratoryId, plannedDate: { gte: start, lt: end } },
      orderBy: [{ plannedDate: 'asc' }, { collector: 'asc' }, { id: 'asc' }],
      select: { id: true, name: true, completedAt: true, plannedDate: true, collector: true, dispatchedAt: true, stops: { select: { outcome: true } } },
    })
  }

  async candidates(laboratoryId: string) {
    const samples = await this.db.sample.findMany({
      where: eligibleSamples(laboratoryId),
      orderBy: { identification: 'asc' },
      include: { serviceOrder: { select: { id: true, number: true } } },
    })
    return samples.flatMap(sample => sample.serviceOrder ? [{
      id: sample.id,
      identification: sample.identification,
      serviceOrderId: sample.serviceOrder.id,
      orderNumber: sample.serviceOrder.number,
      location: sampleLocation(sample),
    }] : [])
  }

  detail(laboratoryId: string, id: string) {
    return this.db.collectionRoute.findUnique({
      where: { laboratoryId_id: { laboratoryId, id } },
      include: {
        stops: {
          orderBy: { position: 'asc' },
          include: {
            previousStop: { select: { routeId: true } }, nextStop: { select: { routeId: true } },
            plannedBottles: {
              orderBy: [{ sampleId: 'asc' }, { number: 'asc' }],
              select: { number: true, collected: true, sample: { select: {
                id: true, identification: true, type:true, externalIdentification: true, serviceOrderId: true, active: true, inspectionDecision: true,
                serviceOrder: { select: { number: true } },
                recollectionOf:{select:{id:true,identification:true}},
              } } },
            },
          },
        },
      },
    })
  }

  create(laboratoryId: string, plan: RoutePlan, stops: PlannedStop[]) {
    return this.db.$transaction(async tx => {
      // Lock selected samples in a consistent order while validating their OS and creating the route.
      const ids = stops.map(stop => stop.sampleId).sort()
      await tx.$queryRaw`
        SELECT id FROM "Sample" WHERE "laboratoryId" = ${laboratoryId}::uuid
          AND id = ANY(${ids}::uuid[]) ORDER BY id FOR UPDATE
      `
      const samples = await tx.sample.findMany({
        where: { ...eligibleSamples(laboratoryId), id: { in: ids } },
        include: { serviceOrder: { select: { id: true, number: true } } },
      })
      const byId = new Map(samples.map(sample => [sample.id, sample]))
      const planned = stops.map((stop, position) => {
        const sample = byId.get(stop.sampleId)
        if (!sample?.serviceOrder) throw new AppError(409, 'COLLECTION_SAMPLE_UNAVAILABLE')
        return { ...stop, position, sampleCode: sample.identification,
          serviceOrderId: sample.serviceOrder.id, orderNumber: sample.serviceOrder.number }
      })
      const route = await tx.collectionRoute.create({
        data: { ...plan, laboratoryId, collector: plan.collectorId ? await collectionCollector(tx,laboratoryId,plan.collectorId) : plan.collector, stops: { create: planned } },
        select: { id: true },
      })
      return route.id
    })
  }

  async edit(laboratoryId: string, id: string, plan: RoutePlan, stopIds: string[]) {
    await this.db.$transaction(async tx => {
      const previous = await tx.collectionRoute.findUnique({where:{laboratoryId_id:{laboratoryId,id}},select:{collectorId:true}})
      if (previous?.collectorId && !plan.collectorId) throw new AppError(409,'COLLECTION_INVALID_COLLECTOR')
      const name = plan.collectorId ? await collectionCollector(tx,laboratoryId,plan.collectorId) : plan.collector
      const updated = await tx.collectionRoute.updateMany({
        where: { id, laboratoryId, dispatchedAt: null }, data: { ...plan, collector:name },
      })
      if (!updated.count) throw new AppError(409, 'COLLECTION_ROUTE_NOT_EDITABLE')
      const stops = await tx.collectionStop.findMany({
        where: { laboratoryId, routeId: id }, select: { id: true },
      })
      const existing = new Set(stops.map(stop => stop.id))
      if (existing.size !== stopIds.length || stopIds.some(stopId => !existing.has(stopId)))
        throw new AppError(400, 'COLLECTION_INVALID_STOP_ORDER')
      for (const [position, stopId] of stopIds.entries()) {
        await tx.collectionStop.update({
          where: { laboratoryId_id: { laboratoryId, id: stopId } }, data: { position },
        })
      }
    })
  }

  async dispatch(laboratoryId: string, id: string, items: DispatchItems, actor: CollectionActor, preparation?: Preparation) {
    return this.db.$transaction(async tx => {
      await lockPreparation(tx, laboratoryId)
      const rows = await tx.$queryRaw<{ preparation: unknown }[]>`
        SELECT preparation FROM "CollectionRoute"
        WHERE "laboratoryId" = ${laboratoryId}::uuid AND id = ${id}::uuid AND "dispatchedAt" IS NULL FOR UPDATE
      `
      if (!rows.length) throw new AppError(409, 'COLLECTION_ROUTE_ALREADY_DISPATCHED')
      const selection = preparation ?? preparationInput.parse(rows[0].preparation ?? { deviceIds: [], assignments: [] })
      const dispatchedAt = new Date()
      const { snapshot, lotCounts } = await evaluatePreparation(tx, laboratoryId, id, selection, dispatchedAt)
      const blocked = snapshot.issues.filter(issue => issue.action === 'BLOCK')
      if (blocked.length) {
        const reasons = blocked.slice(0, 20).map(issue => issue.subject + ': ' + issue.reason)
        if (blocked.length > reasons.length) reasons.push(`Mais ${blocked.length - reasons.length} pendência(s).`)
        throw new DispatchBlocked(reasons)
      }
      for (const [lotId, count] of lotCounts) await tx.bottlePrepLot.update({
        where: { laboratoryId_id: { laboratoryId, id: lotId } }, data: { used: { increment: count } },
      })
      if (selection.deviceIds.length) {
        const route = await tx.collectionRoute.findUniqueOrThrow({ where: { laboratoryId_id: { laboratoryId, id } } })
        await tx.fieldDeviceAllocation.createMany({ data: selection.deviceIds.map(deviceId => ({
          laboratoryId, deviceId, routeId: id, deliveredAt: dispatchedAt, deliveredBy: actor.name, receivedBy: route.collector,
        })) })
      }
      await tx.collectionRoute.update({
        where: { laboratoryId_id: { laboratoryId, id } },
        data: {
          dispatchedAt, dispatchedBy: actor.name, dispatchItems: items,
          preparation: snapshotJson(selection), dispatchEvidence: snapshotJson(snapshot),
        },
      })
    }, { timeout: 15000 })
  }

  async executeStop(laboratoryId: string, routeId: string, id: string,
    outcome: CollectionOutcome, reason: string | undefined, actor: CollectionActor,
  ) {
    const updated = await this.db.collectionStop.updateMany({
      where: { laboratoryId, routeId, id, sampleId: { not: null }, outcome: null, route: { dispatchedAt: { not: null } } },
      data: { outcome, reason, executedAt: actor.at, executedBy: actor.name },
    })
    if (!updated.count) throw new AppError(409, 'COLLECTION_STOP_NOT_EXECUTABLE')
  }

  reschedule(laboratoryId: string, routeId: string, id: string, plan: RoutePlan) {
    return this.db.$transaction(async tx => {
      const stop = await tx.collectionStop.findFirst({
        where: { laboratoryId, routeId, id, outcome: { in: ['PARTIAL', 'NOT_COLLECTED'] }, nextStop: null },
        include:{plannedBottles:{where:{collected:false}},route:{select:{name:true,collectorId:true}}},
      })
      if (!stop) throw new AppError(409, 'COLLECTION_STOP_NOT_RESCHEDULABLE')
      if(stop.route.collectorId&&!plan.collectorId)throw new AppError(409,'COLLECTION_INVALID_COLLECTOR')
      const collector = plan.collectorId ? await collectionCollector(tx,laboratoryId,plan.collectorId) : plan.collector
      const route = await tx.collectionRoute.create({
        data: { ...plan, collector, laboratoryId, name:stop.route.name, stops: { create: {
          sampleId: stop.sampleId, serviceOrderId: stop.serviceOrderId, previousStopId: id,
          position: 0, location: stop.location, sampleCode: stop.sampleCode, orderNumber: stop.orderNumber,
          sheet: stop.sheet, bottles: stop.sampleId ? stop.bottles : stop.plannedBottles.length,
          locality:stop.locality, collectionType:stop.collectionType, referencePoint:stop.referencePoint,
          pointCode:stop.pointCode,interestedParty:stop.interestedParty,protocol:stop.protocol,
          plannedBottles:{create:stop.plannedBottles.map(({sampleId,number})=>({sampleId,number}))},
        } } },
        select: { id: true },
      })
      return route.id
    })
  }
}
