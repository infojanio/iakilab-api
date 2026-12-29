import { isDeepStrictEqual } from 'node:util'
import { Prisma, type PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import type { InventoryCommand, InventoryDraft, InventoryRepository } from './Iprisma/inventory-repository.js'
import type { PreparationActor } from './Iprisma/collection-preparation-repository.js'
import { importStockCatalog, listStockCatalog } from './stock-catalog.js'
import { lockPreparation, snapshotJson } from './collection-preparation-evaluation.js'

const Decimal = Prisma.Decimal.clone({ precision: 50 })
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' })
const day = (value: string) => new Date(value + 'T00:00:00.000Z')
const today = () => day(calendar.format(new Date()))
type Audit = { laboratoryId: string; actorId: string; actorName: string; occurredOn: Date }

function required<T>(row: T | null | undefined): T {
 if (!row) throw new AppError(404, 'RECORD_NOT_FOUND')
 return row
}
function checkUnit(quantity: Prisma.Decimal, unit: string) {
 if (unit === 'un' && !quantity.isInteger()) throw new AppError(422, 'STOCK_WHOLE_UNITS_REQUIRED')
}
const conflict = () => new AppError(409, 'STOCK_PREPARATION_CONFLICT')

async function loadInputs(tx: Prisma.TransactionClient, lab: string, inputs: InventoryDraft['inputs']) {
 const ids = [...new Set(inputs.map(input => input.lotId.toLowerCase()))]
 const lots = await tx.stockLot.findMany({ where: { laboratoryId: lab, id: { in: ids } }, include: { item: true } })
 if (lots.length !== ids.length) throw new AppError(404, 'STOCK_LOT_NOT_FOUND')
 const totals = new Map<string, Prisma.Decimal>()
 const byId = new Map(lots.map(lot => [lot.id, lot]))
 for (const input of inputs) {
  const id = input.lotId.toLowerCase()
  const amount = new Decimal(input.quantity)
  checkUnit(amount, required(byId.get(id)).item.unit)
  totals.set(id, (totals.get(id) ?? new Decimal(0)).plus(amount))
 }
 return lots.map(lot => ({ lot, quantity: required(totals.get(lot.id)) }))
}

export class PrismaInventoryRepository implements InventoryRepository {
 constructor(private db: PrismaClient) {}

 async execute(lab: string, actor: PreparationActor, command: InventoryCommand) {
  if (command.action === 'catalog') return listStockCatalog(this.db, lab)
  if (command.action === 'overview') return this.overview(lab)
  if (command.action === 'movements') return this.movements(lab, command.filters)
  try {
   return await this.db.$transaction(async tx => {
    await lockPreparation(tx, lab)
    const occurredOn = today()
    const audit = { laboratoryId: lab, actorId: actor.id, actorName: actor.name, occurredOn }
    switch (command.action) {
     case 'importCatalog': return importStockCatalog(tx, lab, command.data.items)
     case 'settings':
      return tx.stockSettings.upsert({
       where: { laboratoryId: lab }, create: { laboratoryId: lab, warningDays: command.warningDays },
       update: { warningDays: command.warningDays },
      })
     case 'item': {
      const { minimum, unit, name } = command.data
      const amount = new Decimal(minimum)
      checkUnit(amount, unit)
      if (!command.id) return tx.stockItem.create({ data: { laboratoryId: lab, name, unit, minimum: amount } })
      const key = { laboratoryId_id: { laboratoryId: lab, id: command.id } }
      const item = required(await tx.stockItem.findUnique({ where: key }))
      if (item.unit !== unit) throw new AppError(422, 'STOCK_UNIT_IMMUTABLE')
      return tx.stockItem.update({ where: key, data: { name, minimum: amount } })
     }
     case 'entry': {
      const { itemId, code, quantity, receivedOn, expiresOn, supplier, unitCost } = command.data
      const item = required(await tx.stockItem.findUnique({ where: { laboratoryId_id: { laboratoryId: lab, id: itemId } } }))
      const amount = new Decimal(quantity)
      checkUnit(amount, item.unit)
      if (day(receivedOn) > occurredOn) throw new AppError(422, 'STOCK_FUTURE_ENTRY')
      const lot = await tx.stockLot.create({ data: {
       laboratoryId: lab, itemId: item.id, code, balance: amount, receivedOn: day(receivedOn),
       expiresOn: expiresOn ? day(expiresOn) : null, supplier, unitCost,
      } })
      await tx.stockMovement.create({ data: {
       ...audit, occurredOn: lot.receivedOn, lotId: lot.id, kind: 'ENTRY', quantity: amount, unitCost: lot.unitCost,
      } })
      return lot
     }
     case 'assay': {
      const {assayId,lotId,revision}=command.data
      const quantity=new Decimal(command.data.quantity)
      const prior=await tx.stockMovement.findFirst({where:{laboratoryId:lab,assayId,lotId}})
      if(prior){
       if(!prior.quantity.eq(quantity.negated()))throw new AppError(409,'BENCH_ALREADY_CONSUMED')
       return prior
      }
      await tx.$queryRaw`SELECT id FROM "BenchAssay" WHERE "laboratoryId"=${lab}::uuid AND id=${assayId}::uuid FOR UPDATE`
      const assay=required(await tx.benchAssay.findFirst({where:{laboratoryId:lab,id:assayId,
       sample:{active:true,inspectionDecision:{in:['ACCEPTED','ACCEPTED_WITH_RESERVATION']}}},
       include:{sample:{select:{identification:true}},records:{orderBy:{revision:'desc'},take:1}}}))
      if(assay.revision!==revision||!['DRAFT','RETURNED'].includes(assay.records[0]?.stage))
       throw new AppError(409,'BENCH_REVISION_CONFLICT')
      const lot=required(await tx.stockLot.findFirst({where:{laboratoryId:lab,id:lotId},include:{item:true}}))
      checkUnit(quantity,lot.item.unit)
      if(lot.receivedOn>occurredOn||lot.expiresOn&&lot.expiresOn<occurredOn)throw new AppError(409,'STOCK_LOT_EXPIRED')
      const changed=await tx.stockLot.updateMany({where:{laboratoryId:lab,id:lotId,balance:{gte:quantity}},data:{balance:{decrement:quantity}}})
      if(!changed.count)throw new AppError(409,'STOCK_INSUFFICIENT')
      return tx.stockMovement.create({data:{...audit,assayId,assayRevision:revision,lotId,kind:'CONSUMPTION',
       quantity:quantity.negated(),unitCost:lot.unitCost,reason:'Bancada · '+assay.sample.identification+' · '+assayId+' · revisão '+revision}})
     }
     case 'movement': {
      const { lotId, kind, quantity, reason } = command.data
      const key = { laboratoryId_id: { laboratoryId: lab, id: lotId } }
      const lot = required(await tx.stockLot.findUnique({ where: key, include: { item: true } }))
      const amount = new Decimal(quantity)
      checkUnit(amount, lot.item.unit)
      if (new Decimal(lot.balance).plus(amount).lt(0)) throw new AppError(409, 'STOCK_INSUFFICIENT')
      await tx.stockLot.update({ where: key, data: { balance: { increment: amount } } })
      return tx.stockMovement.create({ data: { ...audit, lotId, kind, quantity: amount, unitCost: lot.unitCost, reason } })
     }
     case 'draft': return this.saveDraft(tx, lab, actor, command.id, command.data)
     case 'finalize': return this.finalize(tx, audit, command.id, command.revision)
     case 'reverse': return this.reverse(tx, audit, command.id, command.reason)
    }
   }, { timeout: 15000 })
  } catch (error) {
   if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
    throw new AppError(409, 'DUPLICATE_RECORD')
   throw error
  }
 }

 private async overview(lab: string) {
  const asOf = today()
  const [settings, items] = await Promise.all([
   this.db.stockSettings.findUnique({ where: { laboratoryId: lab } }),
   this.db.stockItem.findMany({
    where: { laboratoryId: lab }, orderBy: { name: 'asc' },
    include: { lots: { orderBy: [{ expiresOn: 'asc' }, { code: 'asc' }] } },
   }),
  ])
  const warningDays = settings?.warningDays ?? 30
  const end = new Date(asOf.getTime() + warningDays * 86400000)
  return {
   warningDays, today: asOf.toISOString().slice(0, 10),
   items: items.map(item => {
    let usable = new Decimal(0)
    const lots = item.lots.map(lot => {
     const expired = Boolean(lot.expiresOn && lot.expiresOn < asOf)
     const status = lot.balance.isZero() ? 'EMPTY' : expired ? 'EXPIRED'
      : lot.expiresOn && lot.expiresOn <= end ? 'EXPIRING' : 'AVAILABLE'
     if (!expired) usable = usable.plus(lot.balance)
     return { ...lot, status }
    })
    return { ...item, lots, usable, status: usable.isZero() ? 'EMPTY' : usable.lte(item.minimum) ? 'LOW' : 'OK' }
   }),
  }
 }

 private async movements(lab: string, filters: Extract<InventoryCommand, { action: 'movements' }>['filters']) {
  const rows = await this.db.stockMovement.findMany({
   where: {
    laboratoryId: lab, kind: filters.kind, lot: { itemId: filters.itemId },
    occurredOn: { gte: filters.from ? day(filters.from) : undefined, lte: filters.to ? day(filters.to) : undefined },
   },
   include: {
    lot: { select: { code: true, item: { select: { id: true, name: true, unit: true } } } },
    preparation: { select: { id: true, code: true } },
    deviceEvent: { select: { id: true, kind: true, device: { select: { id: true, code: true } } } },
   },
   orderBy: [{ occurredOn: 'desc' }, { recordedAt: 'desc' }, { id: 'desc' }],
   take: 51, skip: (filters.page - 1) * 50,
  })
  return { rows: rows.slice(0, 50), hasNext: rows.length > 50 }
 }

 private async saveDraft(tx: Prisma.TransactionClient, lab: string, actor: PreparationActor, id: string, data: InventoryDraft) {
  const { expected, inputs, responsible, condition, preparedAt, expiresAt, ...fields } = data
  const key = { laboratoryId_id: { laboratoryId: lab, id } }
  const current = await tx.bottlePrepLot.findUnique({ where: key })
  if (current && current.stage !== 'DRAFT') throw conflict()
  await loadInputs(tx, lab, inputs)
  const record = snapshotJson({ inputs, responsible, condition, author: actor })
  const values = { ...fields, preparedAt: new Date(preparedAt), expiresAt: expiresAt ? new Date(expiresAt) : null, record }
  if (current && current.revision === (expected ?? 0) + 1 && isDeepStrictEqual(current.record, record) &&
      current.code === fields.code && current.bottleType === fields.bottleType && current.quantity === fields.quantity &&
      current.preparedAt.getTime() === values.preparedAt.getTime() &&
      current.expiresAt?.getTime() === values.expiresAt?.getTime()) return current
  if ((current?.revision ?? null) !== expected) throw conflict()
  if (!current) return tx.bottlePrepLot.create({
   data: { id, laboratoryId: lab, ...values, stage: 'DRAFT', available: false },
  })
  return tx.bottlePrepLot.update({ where: key, data: { ...values, revision: { increment: 1 } } })
 }

 private async finalize(tx: Prisma.TransactionClient, audit: Audit, id: string, revision: number) {
  const { laboratoryId: lab, occurredOn } = audit
  const key = { laboratoryId_id: { laboratoryId: lab, id } }
  const preparation = required(await tx.bottlePrepLot.findUnique({ where: key }))
  if (preparation.stage === 'FINALIZED' && preparation.revision === revision + 1) return preparation
  if (preparation.stage !== 'DRAFT' || preparation.revision !== revision) throw conflict()
  const record = preparation.record as unknown as Pick<InventoryDraft, 'inputs' | 'responsible' | 'condition'> & { author: PreparationActor }
  const lines = await loadInputs(tx, lab, record.inputs)
  let known = new Decimal(0)
  let complete = true
  const used = []
  for (const { lot, quantity } of lines) {
   if (lot.expiresOn && lot.expiresOn < occurredOn) throw new AppError(409, 'STOCK_LOT_EXPIRED')
   if (lot.balance.lt(quantity)) throw new AppError(409, 'STOCK_INSUFFICIENT')
   const cost = lot.unitCost === null ? null : quantity.times(lot.unitCost)
   if (cost === null) complete = false
   else known = known.plus(cost)
   used.push({
    lotId: lot.id, name: lot.item.name, lot: lot.code, quantity: quantity.toFixed(), unit: lot.item.unit,
    unitCost: lot.unitCost?.toFixed() ?? null, cost: cost?.toFixed() ?? null,
   })
  }
  for (const { lot, quantity } of lines) {
   await tx.stockLot.update({ where: { laboratoryId_id: { laboratoryId: lab, id: lot.id } },
    data: { balance: { decrement: quantity } } })
   await tx.stockMovement.create({ data: {
    ...audit, preparationId: id, lotId: lot.id, kind: 'CONSUMPTION', quantity: quantity.negated(), unitCost: lot.unitCost,
   } })
  }
  return tx.bottlePrepLot.update({ where: key, data: {
   stage: 'FINALIZED', revision: { increment: 1 }, available: preparation.quantity > 0,
   record: snapshotJson({ ...record, inputs: used, cost: {
    known: known.toFixed(), total: complete ? known.toFixed() : null,
    perBottle: complete && preparation.quantity > 0 ? known.div(preparation.quantity).toFixed() : null,
   }, finalizedBy: { id: audit.actorId, name: audit.actorName }, finalizedAt: new Date() }),
  } })
 }

 private async reverse(tx: Prisma.TransactionClient, audit: Audit, id: string, reason: string) {
  const lab = audit.laboratoryId
  const key = { laboratoryId_id: { laboratoryId: lab, id } }
  const preparation = required(await tx.bottlePrepLot.findUnique({ where: key }))
  if (preparation.stage === 'REVERSED') return preparation
  if (preparation.stage !== 'FINALIZED') throw conflict()
  const referenced = await tx.$queryRaw<{ id: string }[]>`
   SELECT id FROM "CollectionRoute" WHERE "laboratoryId" = ${lab}::uuid
    AND (preparation->'assignments' @> ${JSON.stringify([{ lotId: preparation.id }])}::jsonb
      OR "dispatchEvidence"->'lots' @> ${JSON.stringify([{ id: preparation.id }])}::jsonb) LIMIT 1
  `
  if (preparation.used > 0 || referenced.length) throw new AppError(409, 'STOCK_PREPARATION_IN_USE')
  const consumed = await tx.stockMovement.findMany({ where: { laboratoryId: lab, preparationId: id, kind: 'CONSUMPTION' } })
  for (const row of consumed) {
   const quantity = row.quantity.negated()
   await tx.stockLot.update({ where: { laboratoryId_id: { laboratoryId: lab, id: row.lotId } },
    data: { balance: { increment: quantity } } })
   await tx.stockMovement.create({ data: {
    ...audit, preparationId: id, lotId: row.lotId, kind: 'REVERSAL', quantity, unitCost: row.unitCost, reason,
   } })
  }
  return tx.bottlePrepLot.update({ where: key, data: {
   stage: 'REVERSED', available: false, revision: { increment: 1 },
   record: snapshotJson({ ...(preparation.record as object), reversal: {
    reason, at: new Date(), actor: { id: audit.actorId, name: audit.actorName },
   } }),
  } })
 }
}
