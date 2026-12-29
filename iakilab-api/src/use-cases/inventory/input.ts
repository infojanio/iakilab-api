import { z } from 'zod'

export const inventoryUnits = ['un', 'mL', 'L', 'g', 'kg'] as const
const decimal = z.string().regex(/^\d{1,12}(\.\d{1,6})?$/)
const positive = decimal.refine(value => /[1-9]/.test(value))
const signed = z.string().regex(/^-?\d{1,12}(\.\d{1,6})?$/).refine(value => /[1-9]/.test(value))
const text = z.string().trim().min(1).max(500)
export const itemInput = z.object({ name: text, unit: z.enum(inventoryUnits), minimum: decimal }).strict()
const catalogKey = z.string().regex(/^[a-z0-9-]{1,100}$/)
export const catalogImportInput = z.object({
 items: z.array(itemInput.extend({ catalogKey }).strict()).min(1).max(100),
}).strict().refine(({ items }) => new Set(items.map(item => item.catalogKey)).size === items.length)

export const entryInput = z.object({
 itemId: z.uuid(), code: text, quantity: positive, receivedOn: z.iso.date(),
 expiresOn: z.iso.date().optional(), supplier: text.optional(), unitCost: decimal.optional(),
}).strict().refine(row => !row.expiresOn || row.expiresOn >= row.receivedOn)
export const movementInput = z.object({
 lotId: z.uuid(), kind: z.enum(['LOSS', 'ADJUSTMENT']), quantity: signed, reason: text,
}).strict().refine(row => row.kind !== 'LOSS' || row.quantity.startsWith('-'))
export const settingsInput = z.object({ warningDays: z.number().int().min(1).max(365) }).strict()
export const revision = z.number().int().positive()
export const assayInput = z.strictObject({assayId:z.uuid(),revision,lotId:z.uuid(),quantity:positive})
export const draftInput = z.object({
 expected: revision.nullable(), code: text, bottleType: text, quantity: z.number().int().min(0).max(100000),
 preparedAt: z.iso.datetime({ offset: true }), expiresAt: z.iso.datetime({ offset: true }).optional(),
 responsible: text, condition: text.optional(),
 inputs: z.array(z.object({ lotId: z.uuid(), quantity: positive }).strict()).max(100),
}).strict().refine(row => !row.expiresAt || Date.parse(row.expiresAt) >= Date.parse(row.preparedAt))
export const reverseInput = z.object({ reason: text }).strict()
export const movementFilters = z.object({
 itemId: z.uuid().optional(), kind: z.enum(['ENTRY', 'CONSUMPTION', 'LOSS', 'ADJUSTMENT', 'REVERSAL']).optional(),
 from: z.iso.date().optional(), to: z.iso.date().optional(),
 page: z.coerce.number().int().min(1).max(10000).default(1),
}).strict().refine(row => !row.from || !row.to || row.from <= row.to)
