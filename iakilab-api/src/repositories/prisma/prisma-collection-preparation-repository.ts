import { Prisma, type PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import type { CollectionPreparationRepository } from './Iprisma/collection-preparation-repository.js'
import { evaluatePreparation, lockPreparation, publicDeviceEvent, snapshotJson } from './collection-preparation-evaluation.js'

type Args<Method extends keyof CollectionPreparationRepository> = Parameters<CollectionPreparationRepository[Method]>

export class PrismaCollectionPreparationRepository implements CollectionPreparationRepository {
 constructor(private db: PrismaClient) {}

 private transact<T>(lab: string, work: (tx: Prisma.TransactionClient) => Promise<T>) {
  return this.db.$transaction(async tx => {
   await lockPreparation(tx, lab)
   return work(tx)
  }, { timeout: 15000 })
 }

 async catalog(lab: string) {
  const [devices, lots, rules] = await Promise.all([
   this.db.fieldDevice.findMany({ where: { laboratoryId: lab }, orderBy: { code: 'asc' },
    include: { events: { orderBy: [{ occurredAt: 'desc' }, { recordedAt: 'desc' }] } } }),
   this.db.bottlePrepLot.findMany({ where: { laboratoryId: lab }, orderBy: { preparedAt: 'desc' } }),
   this.db.dispatchRule.findMany({ where: { laboratoryId: lab }, orderBy: { id: 'asc' } }),
  ])
  return { devices: devices.map(({ events, ...device }) => ({ ...device, events: events.map(publicDeviceEvent) })), lots, rules }
 }

 saveDevice(lab: string, id: string | undefined, data: Args<'saveDevice'>[2]) {
  return this.transact(lab, async tx => {
   const { serial, ...fields } = data
   const record = { ...fields, serial: serial ?? null }
   if (!id) return tx.fieldDevice.create({ data: { laboratoryId: lab, ...record } })
   const changed = await tx.fieldDevice.updateMany({ where: { laboratoryId: lab, id }, data: record })
   if (!changed.count) throw new AppError(404, 'RECORD_NOT_FOUND')
   return tx.fieldDevice.findUnique({ where: { laboratoryId_id: { laboratoryId: lab, id } } })
  })
 }

 addEvent(lab: string, id: string, data: Args<'addEvent'>[2], actor: Args<'addEvent'>[3], evidence?: Args<'addEvent'>[4]) {
  return this.transact(lab, async tx => {
   const device = await tx.fieldDevice.findUnique({ where: { laboratoryId_id: { laboratoryId: lab, id } } })
   if (!device) throw new AppError(404, 'RECORD_NOT_FOUND')
   const { kind, occurredAt, supersedesId, ...fields } = data
   if (Date.parse(occurredAt) > Date.now()) throw new AppError(422, 'PREPARATION_FUTURE_EVENT')
   let inheritedEvidence: Prisma.JsonValue = null
   if (supersedesId) {
    const original = await tx.fieldDeviceEvent.findFirst({ where: { laboratoryId: lab, deviceId: id, id: supersedesId, kind } })
    if (!original) throw new AppError(404, 'PREPARATION_REFERENCE_NOT_FOUND')
    inheritedEvidence = original.evidence
   }
   if (data.kind === 'VERIFICATION' && data.adjustmentId) {
    const adjustment = await tx.fieldDeviceEvent.findFirst({
     where: { laboratoryId: lab, deviceId: id, id: data.adjustmentId, kind: 'ADJUSTMENT', occurredAt: { lte: new Date(occurredAt) } },
    })
    if (!adjustment) throw new AppError(422, 'PREPARATION_INVALID_ADJUSTMENT')
   }
   const attachment = evidence ?? inheritedEvidence
   return publicDeviceEvent(await tx.fieldDeviceEvent.create({ data: {
    laboratoryId: lab, deviceId: id, kind, occurredAt: new Date(occurredAt), supersedesId,
    record: snapshotJson({ ...fields, author: actor }),
    evidence: attachment ? snapshotJson(attachment) : Prisma.DbNull,
   } }))
  })
 }

 async evidence(lab: string, id: string) {
  const event = await this.db.fieldDeviceEvent.findFirst({ where: { laboratoryId: lab, id }, select: { evidence: true } })
  return (event?.evidence ?? null) as Awaited<ReturnType<CollectionPreparationRepository['evidence']>>
 }

 saveLot(lab: string, id: string | undefined, data: Args<'saveLot'>[2], actor: Args<'saveLot'>[3]) {
  return this.transact(lab, async tx => {
   const { responsible, inputs, condition, preparedAt, expiresAt, ...fields } = data
   const record = {
    ...fields, preparedAt: new Date(preparedAt), expiresAt: expiresAt ? new Date(expiresAt) : null,
    record: snapshotJson({ responsible, inputs, condition, author: actor }),
   }
   if (!id) return tx.bottlePrepLot.create({ data: { laboratoryId: lab, ...record } })
   const changed = await tx.bottlePrepLot.updateMany({ where: { laboratoryId: lab, id, stage: 'LEGACY' }, data: record })
   if (!changed.count) throw new AppError(404, 'RECORD_NOT_FOUND')
   return tx.bottlePrepLot.findUnique({ where: { laboratoryId_id: { laboratoryId: lab, id } } })
  })
 }

 saveRules(lab: string, data: Args<'saveRules'>[1]) {
  return this.transact(lab, async tx => {
   await tx.dispatchRule.deleteMany({ where: { laboratoryId: lab } })
   await tx.dispatchRule.createMany({ data: data.map(rule => ({ laboratoryId: lab, ...rule })) })
   return tx.dispatchRule.findMany({ where: { laboratoryId: lab } })
  })
 }

 evaluate(lab: string, id: string, data: Args<'evaluate'>[2], save: boolean) {
  return this.transact(lab, async tx => {
   await tx.$queryRaw`SELECT id FROM "CollectionRoute" WHERE "laboratoryId"=${lab}::uuid AND id=${id}::uuid FOR UPDATE`
   const { snapshot } = await evaluatePreparation(tx, lab, id, data, new Date())
   if (save) await tx.collectionRoute.update({
    where: { laboratoryId_id: { laboratoryId: lab, id } }, data: { preparation: snapshotJson(data) },
   })
   return snapshot
  })
 }
}
