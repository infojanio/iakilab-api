import { equipmentStatus } from '../../lib/equipment.js'
import { Prisma } from '@prisma/client'
import { AppError } from '../../domain.js'
import type { Preparation } from '../../lib/collection-preparation-input.js'

export async function lockPreparation(tx: Prisma.TransactionClient, lab: string) {
 await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${'iakilab:collection-preparation:' + lab}, 0))`
}

export function publicDeviceEvent<T extends { evidence: Prisma.JsonValue }>(event: T) {
 const { evidence, ...row } = event
 return { ...row, hasEvidence: Boolean(evidence) }
}

const key = ({ stopId, sampleId, number }: { stopId: string; sampleId: string; number: number }) =>
 `${stopId}/${sampleId}/${number}`
const normalize = (value?: string | null) => value?.trim().toLocaleLowerCase('pt-BR')
const hours = (at: Date, start: Date, interval?: number | null) =>
 interval != null && at.getTime() >= start.getTime() + interval * 3600000

export async function evaluatePreparation(tx: Prisma.TransactionClient, lab: string, routeId: string, selection: Preparation, at: Date) {
 const route = await tx.collectionRoute.findUnique({
  where: { laboratoryId_id: { laboratoryId: lab, id: routeId } },
  include: { stops: { include: { plannedBottles: { select: { number: true, sampleId: true, sample: { select: { identification: true } } } } } } },
 })
 if (!route) throw new AppError(404, 'RECORD_NOT_FOUND')
 if (route.dispatchedAt) throw new AppError(409, 'COLLECTION_ROUTE_ALREADY_DISPATCHED')
 const bottles = route.stops.flatMap(stop => {
  const planned = stop.plannedBottles.map(row => ({ stopId: stop.id, sampleId: row.sampleId, number: row.number, sample: row.sample.identification }))
  const sampleId = stop.sampleId
  return planned.length || !sampleId ? planned : Array.from({ length: stop.bottles }, (_, index) => ({
   stopId: stop.id, sampleId, number: index + 1, sample: stop.sampleCode,
  }))
 })
 const planned = new Set(bottles.map(key))
 if (selection.assignments.some(row => !planned.has(key(row)))) throw new AppError(422, 'PREPARATION_INVALID_BOTTLE')
 const assignments = new Map(selection.assignments.map(row => [key(row), row.lotId]))
 const lotCounts = new Map<string, number>()
 for (const { lotId } of selection.assignments) lotCounts.set(lotId, (lotCounts.get(lotId) ?? 0) + 1)
 const [devices, lots, rules, profiles] = await Promise.all([
  tx.fieldDevice.findMany({ where: { laboratoryId: lab, id: { in: selection.deviceIds } }, include: {
   parameters: true,
   allocations: { take: 1, orderBy: { deliveredAt: 'desc' }, select: { deliveredAt: true, returnedAt: true } },
   events: { where: { occurredAt: { lte: at } }, orderBy: [{ occurredAt: 'desc' }, { recordedAt: 'desc' }, { id: 'desc' }] },
  } }),
  tx.bottlePrepLot.findMany({ where: { laboratoryId: lab, id: { in: [...lotCounts.keys()] }, stage: { in: ['LEGACY', 'FINALIZED'] } } }),
  tx.dispatchRule.findMany({ where: { laboratoryId: lab }, orderBy: { id: 'asc' } }),
  tx.fieldProfile.findMany({ where: { laboratoryId: lab, collectionType: { in: route.stops.flatMap(stop => stop.collectionType ? [stop.collectionType] : []) } } }),
 ])
 if (devices.length !== selection.deviceIds.length || lots.length !== lotCounts.size)
  throw new AppError(404, 'PREPARATION_REFERENCE_NOT_FOUND')

 type Rule = typeof rules[number]
 type Issue = { condition: string; subject: string; reason: string; action: string; ruleId?: string }
 const issues: Issue[] = []
 function apply(condition: string, subject: string, reason: string, applies: (rule: Rule) => boolean, observed = false) {
  const matched = rules.filter(rule => rule.condition === condition && applies(rule))
  for (const rule of matched) issues.push({ condition, subject, reason, action: rule.action, ruleId: rule.id })
  if (observed && !matched.length) issues.push({ condition, subject, reason, action: 'INFO' })
 }

 const expectedParameters = [...new Set(profiles.flatMap(profile => (profile.parameters as { name: string }[]).map(row => row.name)))]
 const deviceSnapshots = devices.map(({ events, allocations, ...device }) => {
  const firstIssue = issues.length
  const superseded = new Set(events.map(event => event.supersedesId))
  const current = events.filter(event => !superseded.has(event.id))
  const calibration = current.find(event => event.kind === 'CALIBRATION')
  const verification = current.find(event => event.kind === 'VERIFICATION')
  const adjustment = current.find(event => event.kind === 'ADJUSTMENT')
  const record = verification?.record as { result?: string; adjustmentId?: string } | undefined
  const adjustmentIds = new Set<string>()
  let previous = adjustment
  while (previous) {
   adjustmentIds.add(previous.id)
   previous = events.find(event => event.id === previous?.supersedesId)
  }
  const afterAdjustment = adjustment && current.find(event => {
   const data = event.record as { result?: string; adjustmentId?: string }
   return event.kind === 'VERIFICATION' && event.occurredAt >= adjustment.occurredAt &&
    Boolean(data.adjustmentId && adjustmentIds.has(data.adjustmentId))
  })
  const nextAt = (calibration?.record as { nextAt?: string } | undefined)?.nextAt
  const calibrationExpired = Boolean(nextAt && Date.parse(nextAt) <= at.getTime())
  const subject = device.code + ' · ' + device.name
  const allocated = allocations.some(row=>!row.returnedAt)
  const state = equipmentStatus(device, events, allocated, at, allocations[0]?.deliveredAt)
  if (allocated || state.operational === 'MAINTENANCE' || device.profile && (state.blocking || (device.profile as { usage?: string }).usage === 'LABORATORY'))
   issues.push({ condition: 'EQUIPMENT_UNAVAILABLE', subject, reason: 'Equipamento indisponível para esta coleta.', action: 'BLOCK' })
  const applies = (rule: Rule) =>
   (!rule.deviceType || normalize(rule.deviceType) === normalize(device.type)) &&
   (!rule.collectionType || route.stops.some(stop => normalize(stop.collectionType) === normalize(rule.collectionType)))
  if (!device.active) apply('DEVICE_INACTIVE', subject, 'Aparelho inativo.', applies, true)
  if (!calibration) apply('CALIBRATION_MISSING', subject, 'Calibração ausente.', applies, true)
  if (calibration) apply('CALIBRATION_EXPIRED', subject, 'Calibração vencida.', rule =>
   applies(rule) && (calibrationExpired || hours(at, calibration.occurredAt, rule.intervalHours)), calibrationExpired)
  if (!verification) apply('VERIFICATION_MISSING', subject, 'Verificação ausente.', applies, true)
  if (verification) apply('VERIFICATION_EXPIRED', subject, 'Verificação fora do prazo definido.', rule =>
   applies(rule) && hours(at, verification.occurredAt, rule.intervalHours))
  if (record?.result === 'FAILED') apply('VERIFICATION_FAILED', subject, 'Última verificação reprovada.', applies, true)
  if (adjustment) {
   const approved = afterAdjustment && (afterAdjustment.record as { result?: string }).result === 'APPROVED'
   apply('POST_ADJUSTMENT', subject, 'Ajuste sem verificação posterior aprovada dentro do prazo.', rule =>
    applies(rule) && (!approved || hours(at, afterAdjustment?.occurredAt ?? adjustment.occurredAt, rule.intervalHours)), !approved)
  }
  return { ...device, calibration: calibration && publicDeviceEvent(calibration),
   verification: verification && publicDeviceEvent(verification), adjustment: adjustment && publicDeviceEvent(adjustment),
   postAdjustmentVerification: afterAdjustment && publicDeviceEvent(afterAdjustment), conditions: issues.slice(firstIssue) }
 })
 const lotsById = new Map(lots.map(lot => [lot.id, lot]))
 const stops = new Map(route.stops.map(stop => [stop.id, stop]))
 const bottleSnapshots = bottles.map(bottle => {
  const lotId = assignments.get(key(bottle))
  const lot = lotId && lotsById.get(lotId)
  const subject = (stops.get(bottle.stopId)?.location || '') + ' · Amostra ' + bottle.sample + ' · Frasco ' + String(bottle.number).padStart(4,'0')
  const applies = (rule: Rule) => !rule.collectionType || normalize(stops.get(bottle.stopId)?.collectionType) === normalize(rule.collectionType)
  const firstIssue = issues.length
  if (!lot) apply('LOT_MISSING', subject, 'Frasco sem lote de preparo.', applies, true)
  if (lot && lot.expiresAt && lot.expiresAt <= at) apply('LOT_EXPIRED', subject, 'Lote ' + lot.code + ' vencido.', applies, true)
  if (lot && (!lot.available || lot.preparedAt > at || lot.used + (lotCounts.get(lot.id) ?? 0) > lot.quantity)) {
   const reason = 'Lote ' + lot.code + ' indisponível ou com saldo insuficiente.'
   if (lot.stage === 'FINALIZED') issues.push({ condition: 'LOT_UNAVAILABLE', subject, reason, action: 'BLOCK' })
   else apply('LOT_UNAVAILABLE', subject, reason, applies, true)
  }
  return { ...bottle, lotId: lotId ?? null, conditions: issues.slice(firstIssue) }
 })
 return {
  snapshot: {
   evaluatedAt: at.toISOString(), expectedParameters,
   devices: deviceSnapshots,
   lots: lots.map(lot => ({ ...lot, assigned: lotCounts.get(lot.id) })),
   bottles: bottleSnapshots,
   issues,
   rules,
  },
  lotCounts,
 }
}

export function snapshotJson(value: unknown): Prisma.InputJsonValue {
 return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue
}

