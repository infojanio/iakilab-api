import { equipmentProfile } from './equipment.js'
import { z } from 'zod'

export const prepId = z.string().uuid().transform(value => value.toLowerCase())
const text = z.string().trim().min(1).max(500)
const timestamp = z.iso.datetime({ offset: true })
const material = z.object({ name: text, lot: text, quantity: text.optional(), unit: text.optional() }).strict()
export const deviceInput = z.object({ code: text.optional(), name: text, type: text, serial: text.optional(), active: z.boolean(), profile: equipmentProfile.optional(), parameters: z.array(text).max(50).optional() }).strict()
export const equipmentImportInput = z.object({
 items: z.array(deviceInput.pick({ name: true, serial: true, parameters: true }).extend({
  catalogKey: z.string().regex(/^[a-z0-9-]{1,100}$/), code: deviceInput.shape.code.unwrap(),
 }).strict()).min(1).max(50),
}).strict()
const eventBase = z.object({
 occurredAt: timestamp, responsible: text, procedure: text, notes: text.optional(),
 standards: z.array(material).max(30), requestId: prepId.optional(),
 stock: z.array(z.object({ lotId: prepId, quantity: z.string().regex(/^\d{1,12}(\.\d{1,6})?$/).refine(value => /[1-9]/.test(value)) }).strict()).max(30).optional(), supersedesId: prepId.optional(), correctionReason: text.optional(),
})
export const deviceEventInput = z.discriminatedUnion('kind', [
 eventBase.extend({ kind: z.literal('CALIBRATION'), certificate: text.optional(), calibrationType: z.enum(['INTERNAL','EXTERNAL']).optional(),
  provider: text.optional(), uncertainty: text.optional(), criterion: text.optional(), outcome: text.optional(),
  conformity: z.enum(['APPROVED','FAILED']).optional(), nextAt: timestamp.optional() }).strict(),
 eventBase.extend({ kind: z.literal('ADJUSTMENT'), adjustment: text, reason: text.optional(), before: text.optional(), after: text.optional(), followUp: text.optional() }).strict(),
 eventBase.extend({
  kind: z.literal('VERIFICATION'), result: z.enum(['APPROVED', 'FAILED']), adjustmentId: prepId.optional(),
  readings: z.array(z.object({ name: text, value: text, unit: text.optional(), criterion: text.optional(), reference: text.optional() }).strict()).max(40),
 }).strict(),
 eventBase.extend({
  kind: z.literal('MAINTENANCE'), maintenanceType: z.enum(['PREVENTIVE','CORRECTIVE']),
  completedAt: timestamp.optional(), nextAt: timestamp.optional(), provider: text.optional(),
  parts: text.optional(), cost: z.string().regex(/^\d{1,12}(\.\d{1,6})?$/).optional(), outcome: text.optional(),
 }).strict(),
 eventBase.extend({ kind: z.literal('DOCUMENT'), documentType: z.enum(['MANUAL','CERTIFICATE','INVOICE','SOP','MAINTENANCE','REPORT','OTHER']) }).strict(),
 eventBase.extend({ kind: z.literal('RELEASE'), reason: text, functionalCheck: z.literal(true).optional() }).strict(),
]).refine(row => Boolean(row.supersedesId) === Boolean(row.correctionReason))
 .refine(row => !row.stock?.length || Boolean(row.requestId) && ['CALIBRATION','VERIFICATION','ADJUSTMENT'].includes(row.kind))
 .refine(row => !('nextAt' in row) || !row.nextAt || Date.parse(row.nextAt) >= Date.parse(row.occurredAt))
 .refine(row => row.kind !== 'MAINTENANCE' || !row.completedAt || Date.parse(row.completedAt) >= Date.parse(row.occurredAt))
export const lotInput = z.object({
 code: text, bottleType: text, quantity: z.number().int().min(1).max(100000),
 preparedAt: timestamp, expiresAt: timestamp.optional(), available: z.boolean(),
 responsible: text, condition: text.optional(), inputs: z.array(material).max(50),
}).strict().refine(row => !row.expiresAt || Date.parse(row.expiresAt) >= Date.parse(row.preparedAt))
export const ruleConditions = [
 'DEVICE_INACTIVE', 'CALIBRATION_MISSING', 'CALIBRATION_EXPIRED', 'VERIFICATION_MISSING', 'VERIFICATION_EXPIRED',
 'VERIFICATION_FAILED', 'POST_ADJUSTMENT', 'LOT_MISSING', 'LOT_EXPIRED', 'LOT_UNAVAILABLE',
] as const
export const rulesInput = z.array(z.object({
 condition: z.enum(ruleConditions), action: z.enum(['WARN', 'BLOCK']),
 deviceType: text.optional(), collectionType: text.optional(), intervalHours: z.number().int().min(1).max(87600).optional(),
}).strict()
 .refine(row => !row.condition.startsWith('LOT_') || !row.deviceType)
 .refine(row => row.condition !== 'VERIFICATION_EXPIRED' || row.intervalHours !== undefined)
 .refine(row => !row.intervalHours || ['CALIBRATION_EXPIRED','VERIFICATION_EXPIRED','POST_ADJUSTMENT'].includes(row.condition)))
 .max(100)
 .refine(rows => new Set(rows.map(row => JSON.stringify([
  row.condition, row.deviceType?.toLocaleLowerCase('pt-BR'), row.collectionType?.toLocaleLowerCase('pt-BR'),
 ]))).size === rows.length, 'A condição deve ter uma única ação por tipo de aparelho e coleta.')
export const preparationInput = z.object({
 deviceIds: z.array(prepId).max(50).refine(ids => new Set(ids).size === ids.length),
 assignments: z.array(z.object({
  stopId: prepId, sampleId: prepId, number: z.number().int().min(1).max(20), lotId: prepId,
 }).strict()).max(10000),
}).strict().refine(row => new Set(row.assignments.map(({ stopId, sampleId, number }) => `${stopId}/${sampleId}/${number}`)).size === row.assignments.length)

export type Preparation = z.infer<typeof preparationInput>
export type EventInput = z.infer<typeof deviceEventInput>
export type RuleInput = z.infer<typeof rulesInput>[number]
