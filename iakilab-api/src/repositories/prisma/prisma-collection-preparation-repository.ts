import { digest } from '../../lib/crypto.js'
import { equipmentCategories, equipmentDay, equipmentParameters, equipmentStatus } from '../../lib/equipment.js'
import { Prisma, type PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import type { CollectionPreparationRepository, PreparationActor } from './Iprisma/collection-preparation-repository.js'
import { evaluatePreparation, lockPreparation, publicDeviceEvent, snapshotJson } from './collection-preparation-evaluation.js'

type Args<Method extends keyof CollectionPreparationRepository> = Parameters<NonNullable<CollectionPreparationRepository[Method]>>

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
    include: { parameters: true, allocations: { take: 1, orderBy: { deliveredAt: 'desc' }, select: { deliveredAt: true, returnedAt: true } }, events: { orderBy: [{ occurredAt: 'desc' }, { recordedAt: 'desc' }] } } }),
   this.db.bottlePrepLot.findMany({ where: { laboratoryId: lab }, orderBy: { preparedAt: 'desc' } }),
   this.db.dispatchRule.findMany({ where: { laboratoryId: lab }, orderBy: { id: 'asc' } }),
  ])
  return { devices: devices.map(({ events, allocations, ...device }) => ({
   ...device, state: equipmentStatus(device, events, allocations.some(row=>!row.returnedAt), undefined, allocations[0]?.deliveredAt),
   events: events.filter(event => !['AUDIT','BENCH_USE'].includes(event.kind)).map(publicDeviceEvent),
  })), lots, rules }
 }

 private async parameters(db: Prisma.TransactionClient, lab: string) {
  const profiles = await db.fieldProfile.findMany({ where: { laboratoryId: lab }, select: { parameters: true } })
  return [...new Set([...equipmentParameters, ...profiles.flatMap(row =>
   (row.parameters as { name?: string }[]).flatMap(parameter => parameter.name ? [parameter.name] : []))])].sort()
 }

 async equipment(lab: string, id?: string) {
  const [rows, custom, parameters] = await Promise.all([
   this.db.fieldDevice.findMany({ where: { laboratoryId: lab, id }, orderBy: { code: 'asc' },
    include: {
     parameters: true,
     events: { orderBy: [{ occurredAt: 'desc' }, { recordedAt: 'desc' }] },
     allocations: { include: { route: { select: { id: true, name: true, plannedDate: true,
      stops: { select: { serviceOrderId: true, sampleId: true, sampleCode: true, orderNumber: true } },
     } } }, orderBy: { deliveredAt: 'desc' } },
    } }),
   this.db.fieldDeviceCategory.findMany({ where: { laboratoryId: lab }, orderBy: { name: 'asc' } }),
   this.parameters(this.db, lab),
  ])
  const used = id ? await this.db.$queryRaw<{ id: string; identification: string; analysisEquipment: unknown }[]>`
   SELECT id, identification, "analysisEquipment" FROM "Sample" WHERE "laboratoryId" = ${lab}::uuid AND
    "analysisEquipment" @> ${JSON.stringify([{ id: id.toLowerCase() }])}::jsonb
   ORDER BY "collectedAt" DESC LIMIT 200
  ` : undefined
  const fieldMeasurements = id ? await this.db.$queryRaw<{ id: string; routeId: string; location: string; measurement: unknown }[]>`
   SELECT s.id, s."routeId", s.location, entry.value AS measurement
   FROM "CollectionStop" s
   CROSS JOIN LATERAL jsonb_array_elements(coalesce(s."fieldRecord"->'measurements','[]'::jsonb)) entry
   WHERE s."laboratoryId" = ${lab}::uuid AND entry.value->'equipment'->>'id' = ${id.toLowerCase()}
   ORDER BY entry.value->>'measuredAt' DESC LIMIT 200
  ` : undefined
  const historicalRoutes = id ? await this.db.$queryRaw<{ id: string; name: string | null; dispatchedAt: Date }[]>`
   SELECT r.id, r.name, r."dispatchedAt" FROM "CollectionRoute" r
   WHERE r."laboratoryId" = ${lab}::uuid
    AND r."dispatchEvidence"->'devices' @> ${JSON.stringify([{ id: id.toLowerCase() }])}::jsonb
    AND NOT EXISTS (SELECT 1 FROM "FieldDeviceAllocation" a WHERE a."laboratoryId"=r."laboratoryId"
      AND a."routeId"=r.id AND a."deviceId"=${id}::uuid)
   ORDER BY r."dispatchedAt" DESC LIMIT 200
  ` : undefined
  if (id && !rows.length) throw new AppError(404, 'RECORD_NOT_FOUND')
  return { used, fieldMeasurements, historicalRoutes, categories: [...equipmentCategories, ...custom.map(row => row.name)], parameters,
   devices: rows.map(({ events, ...row }) => ({
    ...row, state: equipmentStatus(row, events, row.allocations.some(allocation => !allocation.returnedAt), undefined, row.allocations[0]?.deliveredAt),
    events: id ? events.filter(event=>event.kind!=='BENCH_USE').map(publicDeviceEvent) : undefined,
    allocations: id ? row.allocations : undefined,
   })),
  }
 }

 saveCategory(lab: string, name: string) {
  if (equipmentCategories.includes(name)) throw new AppError(409, 'DUPLICATE_RECORD')
  return this.db.fieldDeviceCategory.upsert({
   where: { laboratoryId_name: { laboratoryId: lab, name } }, create: { laboratoryId: lab, name }, update: {},
  })
 }

 async equipmentCatalog(lab: string) {
  const [entries, counts] = await Promise.all([
   this.db.equipmentCatalogItem.findMany({ where: { active: true }, orderBy: [{ category: 'asc' }, { name: 'asc' }] }),
   this.db.fieldDevice.groupBy({ by: ['type'], where: { laboratoryId: lab }, _count: { _all: true } }),
  ])
  const byType = new Map<string, number>()
  for (const row of counts) {
   const type = row.type.trim().toLocaleLowerCase('pt-BR')
   byType.set(type, (byType.get(type) ?? 0) + row._count._all)
  }
  return entries.map(entry => ({
   ...entry, registeredCount: byType.get(entry.type.trim().toLocaleLowerCase('pt-BR')) ?? 0,
  }))
 }

 importEquipment(lab: string, items: Args<'importEquipment'>[1], actor: PreparationActor) {
  return this.transact(lab, async tx => {
   const [entries, devices] = await Promise.all([
    tx.equipmentCatalogItem.findMany({ where: { key: { in: items.map(item => item.catalogKey) } } }),
    tx.fieldDevice.findMany({
     where: { laboratoryId: lab, code: { in: items.map(item => item.code) } }, select: { id: true, code: true },
    }),
   ])
   const references = new Map(entries.map(entry => [entry.key, entry]))
   const existing = new Map(devices.map(device => [device.code, device.id]))
   const codeCounts = new Map<string, number>()
   for (const { code } of items) codeCounts.set(code, (codeCounts.get(code) ?? 0) + 1)
   const results = []
   for (const [index, { catalogKey, ...fields }] of items.entries()) {
    const reference = references.get(catalogKey)
    const deviceId = existing.get(fields.code)
    if (deviceId) results.push({ index, status: 'CODE_CONFLICT', deviceId })
    else if ((codeCounts.get(fields.code) ?? 0) > 1) results.push({ index, status: 'DUPLICATE_CODE' })
    else if (!reference) results.push({ index, status: 'NOT_FOUND' })
    else if (!reference.active) results.push({ index, status: 'INACTIVE' })
    else {
     try {
      const saved = await this.persistDevice(tx, lab, undefined, {
       ...fields, type: reference.type, active: true, profile: {
        category: reference.category, usage: reference.usage as 'FIELD' | 'LABORATORY' | 'BOTH',
        status: 'AVAILABLE', controls: {},
       },
      }, actor, catalogKey)
      results.push({ index, status: 'CREATED', deviceId: saved.id })
     } catch (error) {
      if (!(error instanceof AppError) || error.status !== 422) throw error
      results.push({ index, status: error.code })
     }
    }
   }
   return { results }
  })
 }

 saveDevice(lab: string, id: string | undefined, data: Args<'saveDevice'>[2], actor?: PreparationActor) {
  return this.transact(lab, tx => this.persistDevice(tx, lab, id, data, actor))
 }

 private async persistDevice(
  tx: Prisma.TransactionClient, lab: string, id: string | undefined, data: Args<'saveDevice'>[2],
  actor?: PreparationActor, catalogKey?: string,
 ) {
  const { code, serial, profile, parameters, ...fields } = data
  const previous = id && await tx.fieldDevice.findFirst({ where: { laboratoryId: lab, id }, include: { parameters: true } })
  if (id && !previous) throw new AppError(404, 'RECORD_NOT_FOUND')
  if (profile?.category && !equipmentCategories.includes(profile.category) &&
     !await tx.fieldDeviceCategory.findUnique({ where: { laboratoryId_name: { laboratoryId: lab, name: profile.category } } }))
   throw new AppError(422, 'EQUIPMENT_CATEGORY_INVALID')
  const selected = parameters && [...new Set(parameters)]
  if (selected) {
   const allowed = new Set([...(await this.parameters(tx, lab)), ...(previous ? previous.parameters.map(row => row.parameter) : [])])
   if (selected.some(parameter => !allowed.has(parameter))) throw new AppError(422, 'EQUIPMENT_PARAMETER_INVALID')
  }
  let assignedCode = code || (previous && previous.code)
  if (!assignedCode) {
   const [sequence] = await tx.$queryRaw<{ next: string }[]>`
    SELECT (coalesce(max(substring(code from 5)::numeric), 0) + 1)::text AS next FROM "FieldDevice"
     WHERE "laboratoryId" = ${lab}::uuid AND code ~ '^EQP-[0-9]+$'
   `
   assignedCode = 'EQP-' + sequence.next.padStart(3, '0')
  }
  const values = { ...fields, code: assignedCode, serial: serial ?? null, ...(profile && { profile: snapshotJson(profile) }) }
  const saved = id ? await tx.fieldDevice.update({ where: { laboratoryId_id: { laboratoryId: lab, id } }, data: values })
   : await tx.fieldDevice.create({ data: { laboratoryId: lab, ...values, catalogKey } })
  if (selected) {
   await tx.fieldDeviceParameter.deleteMany({ where: { laboratoryId: lab, deviceId: saved.id } })
   await tx.fieldDeviceParameter.createMany({ data: selected.map(parameter => ({ laboratoryId: lab, deviceId: saved.id, parameter })) })
  }
  if (actor) await tx.fieldDeviceEvent.create({
   data: { laboratoryId: lab, deviceId: saved.id, occurredAt: new Date(), kind: 'AUDIT', record: snapshotJson({
    author: actor, before: previous || null, after: { ...saved, parameters: selected ?? (previous ? previous.parameters.map(row => row.parameter) : []) },
   }) },
  })
  return saved
 }

 returnDevice(lab: string, id: string, routeId: string, condition: string, damage: boolean, actor: PreparationActor) {
  return this.transact(lab, async tx => {
   const at = new Date()
   const updated = await tx.fieldDeviceAllocation.updateMany({
    where: { laboratoryId: lab, deviceId: id, routeId, returnedAt: null },
    data: { returnedAt: at, returnedBy: actor.name, returnCondition: condition },
   })
   if (!updated.count) throw new AppError(404, 'RECORD_NOT_FOUND')
   if (damage) {
    const device = await tx.fieldDevice.findUniqueOrThrow({ where: { laboratoryId_id: { laboratoryId: lab, id } } })
    await tx.fieldDevice.update({ where: { laboratoryId_id: { laboratoryId: lab, id } },
     data: { profile: snapshotJson({ ...(device.profile as object ?? {}), status: 'MAINTENANCE' }) } })
    await tx.fieldDeviceEvent.create({ data: {
     laboratoryId: lab, deviceId: id, occurredAt: at, kind: 'MAINTENANCE',
     record: snapshotJson({ author: actor, responsible: actor.name, procedure: condition, routeId, maintenanceType: 'CORRECTIVE', standards: [] }),
    } })
   }
   return { returnedAt: at }
  })
 }

 addEvent(lab: string, id: string, data: Args<'addEvent'>[2], actor: Args<'addEvent'>[3], evidence?: Args<'addEvent'>[4]) {
  return this.transact(lab, async tx => {
   const device = await tx.fieldDevice.findUnique({ where: { laboratoryId_id: { laboratoryId: lab, id } } })
   if (!device) throw new AppError(404, 'RECORD_NOT_FOUND')
   const { kind, occurredAt, supersedesId, requestId, stock, ...fields } = data
   const requestSignature = requestId ? digest(JSON.stringify({ data, evidence: evidence?.sha256 })) : undefined
   if (requestId) {
    const existing = await tx.fieldDeviceEvent.findFirst({ where: { laboratoryId: lab, id: requestId } })
    if (existing) {
     if (existing.deviceId !== device.id || existing.kind !== kind ||
      (existing.record as { requestSignature?: string }).requestSignature !== requestSignature)
      throw new AppError(409, 'DUPLICATE_RECORD')
     return { ...publicDeviceEvent(existing), replayed: true }
    }
   }
   if (kind === 'RELEASE') {
    const events = await tx.fieldDeviceEvent.findMany({ where: { laboratoryId: lab, deviceId: id } })
    const current = events.filter(row => !events.some(candidate => candidate.supersedesId === row.id))
     .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
    const latest = (eventKind: string) => current.find(row => row.kind === eventKind)
    const verification = latest('VERIFICATION')
    const calibration = latest('CALIBRATION')
    const maintenance = latest('MAINTENANCE')
    const details = (event?: typeof events[number]) => event?.record as Record<string, string> | undefined
    const valid = [details(verification)?.result === 'APPROVED' ? verification : undefined,
     details(calibration)?.conformity === 'APPROVED' ? calibration : undefined].filter(row => row !== undefined)
    const reference = Math.max(0, ...valid.map(row => row.occurredAt.getTime()))
    const hazards = events.filter(row => row.kind === 'ADJUSTMENT' || row.kind === 'MAINTENANCE' ||
     row.kind === 'VERIFICATION' && details(row)?.result === 'FAILED' ||
     row.kind === 'CALIBRATION' && details(row)?.conformity === 'FAILED')
    const intervention = Math.max(Date.parse(details(maintenance)?.completedAt ?? '') || 0,
     ...hazards.map(row => row.occurredAt.getTime()))
    if (!reference || reference < intervention || Date.parse(occurredAt) < intervention ||
     details(verification)?.result === 'FAILED' || details(calibration)?.conformity === 'FAILED' ||
     (maintenance && !details(maintenance)?.completedAt)) throw new AppError(409, 'EQUIPMENT_RELEASE_REQUIRES_EVIDENCE')
   }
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
   const supplies = new Map<string, Prisma.Decimal>()
   for (const row of stock ?? []) supplies.set(row.lotId, (supplies.get(row.lotId) ?? new Prisma.Decimal(0)).plus(row.quantity))
   const lots = await tx.stockLot.findMany({ where: { laboratoryId: lab, id: { in: [...supplies.keys()] } }, include: { item: true } })
   if (lots.length !== supplies.size) throw new AppError(404, 'STOCK_LOT_NOT_FOUND')
   const date = equipmentDay(new Date())
   const selected = lots.map(lot => {
    const quantity = supplies.get(lot.id)!
    if (lot.expiresOn && lot.expiresOn.toISOString().slice(0, 10) < date) throw new AppError(409, 'STOCK_LOT_EXPIRED')
    if (lot.balance.lt(quantity)) throw new AppError(409, 'STOCK_INSUFFICIENT')
    if (lot.item.unit === 'un' && stock?.some(row => row.lotId === lot.id && !new Prisma.Decimal(row.quantity).isInteger()))
     throw new AppError(422, 'STOCK_WHOLE_UNITS_REQUIRED')
    return { lot, quantity }
   })
   const event = await tx.fieldDeviceEvent.create({ data: {
    id: requestId, laboratoryId: lab, deviceId: id, kind, occurredAt: new Date(occurredAt), supersedesId,
    record: snapshotJson({ ...fields, author: actor, requestSignature, ...(selected.length && { stock: selected.map(({ lot, quantity }) => ({
     lotId: lot.id, name: lot.item.name, lot: lot.code, quantity: quantity.toFixed(), unit: lot.item.unit,
     expiresOn: lot.expiresOn?.toISOString().slice(0, 10),
    })) }) }),
    evidence: attachment ? snapshotJson(attachment) : Prisma.DbNull,
   } })
   for (const { lot, quantity } of selected) {
    await tx.stockLot.update({ where: { laboratoryId_id: { laboratoryId: lab, id: lot.id } }, data: { balance: { decrement: quantity } } })
    await tx.stockMovement.create({ data: {
     laboratoryId: lab, lotId: lot.id, deviceEventId: event.id, occurredOn: new Date(date + 'T00:00:00Z'),
     quantity: quantity.negated(), unitCost: lot.unitCost, kind: 'CONSUMPTION', actorId: actor.id, actorName: actor.name,
    } })
   }
   if (kind === 'RELEASE' && (device.profile as { status?: string } | null)?.status === 'MAINTENANCE')
    await tx.fieldDevice.update({ where: { laboratoryId_id: { laboratoryId: lab, id } },
     data: { profile: snapshotJson({ ...(device.profile as object), status: 'AVAILABLE' }) } })
   return publicDeviceEvent(event)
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
