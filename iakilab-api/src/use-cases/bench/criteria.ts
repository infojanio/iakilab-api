import { Prisma } from '@prisma/client'
import { z } from 'zod'

const limit = z.string().regex(/^-?\d{1,9}([.,]\d{1,12})?$/)
const decimal = (v: string) => new Prisma.Decimal(v.replace(',', '.'))
export const criterionSchema = z
  .strictObject({
    operator: z.enum(['Máximo', 'Mínimo', 'Faixa', 'Ausência exigida', 'Condicionado']),
    item: z.string().trim().min(1).max(60),
    basis: z.strictObject({
      source: z.string().trim().min(1).max(160),
      edition: z.string().trim().min(1).max(120),
      condition: z.string().trim().min(1).max(500),
      expression: z.string().trim().min(1).max(100),
      unit: z.string().max(40),
    }).optional(),
    lower: limit.optional(),
    upper: limit.optional(),
  })
  .refine((c) => {
    const min = c.operator === 'Mínimo' || c.operator === 'Faixa'
    const max = c.operator === 'Máximo' || c.operator === 'Faixa'
    return (
      min === !!c.lower &&
      max === !!c.upper &&
      (!c.lower || !c.upper || decimal(c.lower).lte(decimal(c.upper)))
    )
  })
type Criterion = z.infer<typeof criterionSchema>
export function criterionText(c: Criterion) {
  return [c.operator, c.lower, c.upper, c.item].filter(Boolean).join(' ')
}
export function assess(c: Criterion, value: string | null) {
  if (!value || value === 'Não realizado') return 'Sem avaliação'
  if (c.operator === 'Condicionado') return 'Revisar condição ou série'
  if (c.operator === 'Ausência exigida') {
    if (/^(visualmente )?ausente$/iu.test(value)) return 'Ausência registrada'
    if (/^(visualmente )?presente$/iu.test(value)) return 'Divergência · revisão técnica'
  }
  if (c.operator === 'Ausência exigida' || !limit.safeParse(value).success)
    return 'Revisão técnica necessária'
  const n = decimal(value)
  return (c.lower && n.lt(decimal(c.lower))) || (c.upper && n.gt(decimal(c.upper)))
    ? 'Divergência · revisão técnica'
    : 'Dentro do intervalo configurado'
}
