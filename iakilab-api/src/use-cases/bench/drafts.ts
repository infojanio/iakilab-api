import { z } from 'zod'
import type { PackageDefinition } from './packages.js'

const matrix = z.enum(['WATER', 'SOIL'])
const text = z.string().max(2000)
const row = z.strictObject({
  key: z.string().min(1).max(40),
  group: text,
  method: text.optional(),
  format: text.optional(),
  excluded: z.boolean().optional(),
  optional: z.boolean().optional(),
  review: z.boolean().optional(),
  operator: text.optional(),
  criterion: text.optional(),
  lower: text.optional(),
  upper: text.optional(),
  source: text.optional(),
  edition: text.optional(),
  condition: text.optional(),
  expression: text.optional(),
  noCriterionReason: text.optional(),
  position: z.number().int().optional(),
  unit: text.optional(),
})
export const draftRef = z.strictObject({ id: z.uuid(), revision: z.number().int().positive() })
export const listDrafts = z.strictObject({
  action: z.literal('sheet-drafts'),
  matrix,
  id: z.uuid().optional(),
})
export const saveDraft = z.strictObject({
  action: z.literal('save-sheet'),
  matrix,
  base: draftRef.optional(),
  content: z.strictObject({
    schema: z.literal(2),
    step: z.number().int().min(1).max(5),
    name: text,
    model: text,
    source: text,
    context: text,
    purpose: text,
    origin: text,
    stage: text.optional(),
    potability: z.boolean().optional(),
    validFrom: text.optional(),
    validUntil: text.optional(),
    previousId: z.uuid().optional(),
    rows: z.array(row).max(500),
  }),
})
export type DraftRef = z.infer<typeof draftRef>
export type SaveDraft = z.infer<typeof saveDraft>

// Publicação guiada sempre parte da revisão conferida, inclusive nos dados de comparação.
export function matchesSheet(content: unknown, definition: PackageDefinition, previousId?: string) {
  const parsed = saveDraft.shape.content.safeParse(content)
  if (!parsed.success) return false
  const d = parsed.data
  if (
    d.step !== 5 ||
    d.previousId !== previousId ||
    d.name.trim() !== definition.name ||
    d.purpose.trim() !== definition.purpose ||
    d.source.trim() !== definition.source ||
    (d.stage || d.origin).trim() !== definition.origin ||
    d.context.trim() !== (definition.context ?? '') ||
    d.validFrom !== definition.validFrom ||
    d.validUntil !== definition.validUntil ||
    !!d.potability !== !!definition.potability
  )
    return false
  const rows = d.rows.filter((r) => !r.excluded)
  const fields = definition.items.flatMap((item) => item.parameters.map((p) => ({ p, item })))
  if (fields.length !== rows.length || new Set(rows.map((r) => r.key)).size !== rows.length) return false
  return rows.every((row, position) => {
    const field = fields.find(({ p }) => p.position === position)
    if (!field || !row.method || row.method !== field.item.methodId) return false
    const { p } = field
    if (row.key !== p.key || p.required === !!row.optional || p.reportGroup !== row.group.trim()) return false
    const c = p.criterion
    if (!c)
      return (
        row.operator === 'Sem comparação aplicável' &&
        !!p.noCriterionReason &&
        p.noCriterionReason === row.noCriterionReason?.trim()
      )
    const b = c.basis
    return (
      !row.review &&
      !!b &&
      c.operator === row.operator &&
      c.item === row.criterion?.trim() &&
      c.lower === (row.lower || undefined) &&
      c.upper === (row.upper || undefined) &&
      b.source === (row.source?.trim() || definition.source) &&
      b.edition === row.edition?.trim() &&
      b.condition === row.condition?.trim() &&
      b.expression === row.expression?.trim()
    )
  })
}
