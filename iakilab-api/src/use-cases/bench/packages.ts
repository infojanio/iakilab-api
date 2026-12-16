import { z } from 'zod'
import { maxBenchParameters } from './calculation.js'

const label = z.string().trim().min(1).max(120)
const key = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/)
const item = z.strictObject({
  name: label, familyId: z.uuid().optional(), required: z.boolean(),
  parameters: z.array(z.strictObject({
    key, unit: z.string().max(40), expression: z.string().max(20), required: z.boolean(), reference: z.string().trim().max(160),
  })).max(maxBenchParameters).refine(rows => new Set(rows.map(row => row.key)).size === rows.length),
})
export const packageSchema = z.strictObject({
  name: label, matrix: z.enum(['WATER','SOIL']), origin: z.string().trim().max(120), purpose: label,
  source: z.string().trim().max(160), validFrom: z.iso.date().optional(), validUntil: z.iso.date().optional(),
  items: z.array(item).min(1).max(24),
}).refine(value => {
  const ids = value.items.flatMap(row => row.familyId ? [row.familyId] : [])
  return new Set(ids).size === ids.length && (!value.validFrom || !value.validUntil || value.validFrom <= value.validUntil)
})
export const assignPackage = z.strictObject({
  action: z.literal('assign-package'), packageId: z.uuid(), orderId: z.uuid(), sampleId: z.uuid(),
  choices: z.array(z.strictObject({ methodId: z.uuid(), parameterKeys: z.array(key).max(maxBenchParameters) })).min(1).max(24),
})
export type PackageDefinition = z.infer<typeof packageSchema>
export type PackageAssignment = z.infer<typeof assignPackage>
