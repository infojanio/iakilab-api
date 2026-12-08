import { z } from 'zod'

const text = z.string().trim().min(1).max(500)
const optional = text.optional()
export const controls = ['calibration', 'verification', 'beforeUse', 'maintenance'] as const
const control = z.object({
 interval: z.number().int().min(1).max(3650).optional(),
 unit: z.enum(['DAYS', 'MONTHS']).optional(),
 initialLast: z.iso.date().optional(), initialNext: z.iso.date().optional(),
 warningDays: z.number().int().min(0).max(365).default(30),
 criterion: optional, block: z.boolean().default(false),
}).strict().refine(row => Boolean(row.interval) === Boolean(row.unit))
const specs = z.object({
 range: optional, unit: optional, resolution: optional, accuracy: optional, limits: optional,
 environment: optional, method: optional, instructions: optional,
}).strict()
export const equipmentProfile = z.object({
 category: optional, manufacturer: optional, model: optional, asset: optional, responsible: optional,
 location: optional, acquisition: z.iso.date().optional(), commissioned: z.iso.date().optional(),
 usage: z.enum(['FIELD', 'LABORATORY', 'BOTH']).default('BOTH'),
 status: z.enum(['AVAILABLE', 'UNAVAILABLE', 'MAINTENANCE']).default('AVAILABLE'),
 notes: optional, specs: specs.optional(),
 parameterSpecs: z.array(specs.extend({ parameter: text })).max(50).optional(),
 controls: z.partialRecord(z.enum(controls), control).default({}),
}).strict()
export const equipmentCategories = [
 'Instrumentos de medição', 'Equipamentos analíticos', 'Equipamentos de pesagem', 'Equipamentos térmicos',
 'Equipamentos de preparação', 'Equipamentos volumétricos', 'Equipamentos de conservação', 'Equipamentos auxiliares', 'Outros',
]
export const equipmentParameters = [
 'pH', 'Temperatura', 'Turbidez', 'Cloro residual livre', 'Cloro residual total', 'Fluoreto', 'Cor aparente',
 'Condutividade elétrica', 'Oxigênio dissolvido', 'Potássio', 'Sódio', 'Cálcio', 'Magnésio', 'Fósforo', 'Massa',
]
export type EquipmentProfile = z.output<typeof equipmentProfile>
type Event = { id: string; kind: string; occurredAt: Date; supersedesId: string | null; recordedAt?: Date; record: unknown }
const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' })
export const equipmentDay = (date: Date) => day.format(date)
function advance(value: string, interval: number, unit: 'DAYS' | 'MONTHS') {
 const date = new Date(value + 'T00:00:00Z')
 if (unit === 'DAYS') date.setUTCDate(date.getUTCDate() + interval)
 else {
  const original = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + interval)
  const last = new Date(date)
  last.setUTCMonth(last.getUTCMonth() + 1, 0)
  date.setUTCDate(Math.min(original, last.getUTCDate()))
 }
 return date.toISOString().slice(0, 10)
}

export function equipmentStatus(device: { active: boolean; profile?: unknown }, events: Event[], allocated = false, at = new Date(), previousDispatch?: Date) {
 const profile = device.profile as EquipmentProfile | null | undefined
 const today = equipmentDay(at)
 const past = events.filter(row => row.occurredAt <= at)
 const corrected = new Set(past.map(event => event.supersedesId))
 const current = past.filter(event => !corrected.has(event.id)).sort((a, b) =>
  b.occurredAt.getTime() - a.occurredAt.getTime())
 const last = (kind: string) => current.find(row => row.kind === kind)
 const record = (event?: Event) => (event?.record ?? {}) as Record<string, string>
 const calibration = last('CALIBRATION')
 const verification = last('VERIFICATION')
 const maintenance = last('MAINTENANCE')
 const release = last('RELEASE')
 const invalidating = past.some(row => {
  const invalid = row.kind === 'ADJUSTMENT' || row.kind === 'MAINTENANCE' ||
   row.kind === 'VERIFICATION' && record(row).result === 'FAILED' ||
   row.kind === 'CALIBRATION' && record(row).conformity === 'FAILED'
  return invalid && (!release || (release.recordedAt ?? release.occurredAt) <= (row.recordedAt ?? row.occurredAt))
 })
 const due = (key: typeof controls[number], event?: Event) => {
  const setting = profile?.controls?.[key]
  const explicit = record(event).nextAt
  if (explicit) return equipmentDay(new Date(explicit))
  if (!event && setting?.initialNext) return setting.initialNext
  const previous = event ? equipmentDay(event.occurredAt) : setting?.initialLast
  return previous && setting?.interval && setting.unit ? advance(previous, setting.interval, setting.unit) : null
 }
 const calibrationDue = due('calibration', calibration)
 const maintenanceDue = due('maintenance', maintenance)
 const verificationDue = due('verification', verification)
 const beforeUseDue = due('beforeUse', verification)
 const calibrationStatus = calibrationDue
  ? calibrationDue < today ? 'EXPIRED' : calibrationDue <= advance(today, profile?.controls?.calibration?.warningDays ?? 30, 'DAYS')
   ? 'DUE' : 'OK'
  : profile?.controls?.calibration && !calibration ? 'MISSING' : calibration ? 'OK' : 'NA'
 const previousUse = Math.max(previousDispatch?.getTime()??0, last('BENCH_USE')?.occurredAt.getTime()??0)
 const verificationPending = Boolean(
  (profile?.controls?.verification && (!verification && !verificationDue || verificationDue && verificationDue < today)) ||
  (profile?.controls?.beforeUse && (!verification || (beforeUseDue ?? equipmentDay(verification.occurredAt)) < today ||
   !profile.controls.beforeUse.interval && verification.occurredAt.getTime() < previousUse)),
 )
 const maintenancePending = Boolean(profile?.controls?.maintenance && (!maintenance && !maintenanceDue || maintenanceDue && maintenanceDue < today))
 const maintenanceUpcoming = Boolean(maintenanceDue && maintenanceDue >= today &&
  maintenanceDue <= advance(today, profile?.controls?.maintenance?.warningDays ?? 30, 'DAYS'))
 const operational = !device.active ? 'INACTIVE' : allocated ? 'IN_USE'
  : (maintenance && !record(maintenance).completedAt) || profile?.status === 'MAINTENANCE' ? 'MAINTENANCE'
   : invalidating && profile || profile?.status === 'UNAVAILABLE' ? 'UNAVAILABLE' : 'AVAILABLE'
 const metrological = invalidating || record(verification).result === 'FAILED' || record(calibration).conformity === 'FAILED'
  ? 'FAILED' : calibrationStatus === 'EXPIRED' || calibrationStatus === 'MISSING' ? 'EXPIRED'
   : verificationPending ? 'PENDING' : calibrationStatus === 'DUE' ? 'DUE'
    : calibration || verification || profile?.controls?.maintenance ? 'OK' : 'NA'
 const blocking = operational !== 'AVAILABLE' || Boolean(profile && (invalidating ||
  profile.controls?.calibration?.block && ['EXPIRED', 'MISSING'].includes(calibrationStatus) ||
  (profile.controls?.verification?.block || profile.controls?.beforeUse?.block) && verificationPending ||
  profile.controls?.maintenance?.block && maintenancePending))
 return { operational, metrological, calibrationDue, calibrationStatus, verificationPending, maintenanceDue, maintenancePending, maintenanceUpcoming, blocking }
}
