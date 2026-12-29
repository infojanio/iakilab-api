import { Prisma } from '@prisma/client'
import { z } from 'zod'

const limit = z.string().regex(/^-?\d{1,9}([.,]\d{1,12})?$/)
const decimal = (v: string) => new Prisma.Decimal(v.replace(',', '.'))
export const criterionSchema = z
  .strictObject({
    operator: z.enum([
      'Máximo',
      'Mínimo',
      'Faixa',
      'Ausência exigida',
      'Condicionado',
      'Superior a',
      'Inferior a',
      'Presença exigida',
      'Série estatística',
      'Máximo por pH',
      'Máximo por ambiente',
    ]),
    item: z.string().trim().min(1).max(60),
    basis: z
      .strictObject({
        source: z.string().trim().min(1).max(160),
        edition: z.string().trim().min(1).max(120),
        condition: z.string().trim().min(1).max(500),
        expression: z.string().trim().min(1).max(100),
        unit: z.string().max(40),
      })
      .optional(),
    lower: limit.optional(),
    upper: limit.optional(),
  })
  .refine((c) => {
    const min = c.operator === 'Superior a' || c.operator === 'Mínimo' || c.operator === 'Faixa'
    const max = c.operator === 'Inferior a' || c.operator === 'Máximo' || c.operator === 'Faixa'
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
export function assess(
  c: Criterion,
  value: string | null,
  context?: { origin: string; environment?: 'lentic' | 'intermediate' | 'lotic'; ph?: string | null },
): string {
  if (!value || value === 'Não realizado') return 'Sem avaliação'
  if (c.operator === 'Série estatística') return 'Inconclusivo · requer série e plano de amostragem'
  if (c.operator === 'Máximo por ambiente') {
    const grade = /^Água doce · classe ([123])$/.exec(context?.origin ?? '')
    const environment = context?.environment
    if (!grade || !environment) return 'Inconclusivo · informar ambiente e classe da amostra'
    const ranges = {
      lentic: ['0,020', '0,030', '0,050'],
      intermediate: ['0,025', '0,050', '0,075'],
      lotic: ['0,100', '0,100', '0,150'],
    }
    const names = {
      lentic: 'lêntico',
      intermediate: 'intermediário ou tributário direto de lêntico',
      lotic: 'lótico ou tributário de intermediário',
    }
    const upper = ranges[environment][Number(grade[1]) - 1]
    return (
      assess({ ...c, operator: 'Máximo', upper }, value) +
      ' · ' +
      names[environment] +
      ' · máximo ' +
      upper +
      ' mg/L P'
    )
  }
  if (c.operator === 'Máximo por pH') {
    const match = /^Água doce · classe ([123])(?: · |$)/.exec(context?.origin ?? '')
    const ph = context?.ph
    if (!match || !ph || !limit.safeParse(ph).success || decimal(ph).lt(0) || decimal(ph).gt(14))
      return 'Inconclusivo · requer classe e pH válido da mesma amostra'
    const n = decimal(ph)
    const limits = match[1] === '3' ? ['13,3', '5,6', '2,2', '1'] : ['3,7', '2', '1', '0,5']
    const upper = limits[n.lte('7.5') ? 0 : n.lte(8) ? 1 : n.lte('8.5') ? 2 : 3]
    return (
      assess({ ...c, operator: 'Máximo', upper }, value) + ' · pH ' + ph + ' · máximo ' + upper + ' mg/L N'
    )
  }
  if (c.operator === 'Presença exigida') {
    if (/^(visualmente )?presente$/iu.test(value)) return 'Presença registrada'
    if (/^(visualmente )?ausente$/iu.test(value)) return 'Divergência · revisão técnica'
    return 'Inconclusivo · verificar porção e expressão'
  }
  if (c.operator === 'Condicionado') return 'Revisar condição ou série'
  if (c.operator === 'Ausência exigida') {
    if (/^(visualmente )?ausente$/iu.test(value)) return 'Ausência registrada'
    if (/^(visualmente )?presente$/iu.test(value)) return 'Divergência · revisão técnica'
  }
  if (c.operator === 'Ausência exigida' || !limit.safeParse(value).success)
    return 'Inconclusivo · Revisão técnica necessária'
  const n = decimal(value)
  return (c.lower && (c.operator === 'Superior a' ? n.lte(decimal(c.lower)) : n.lt(decimal(c.lower)))) ||
    (c.upper && (c.operator === 'Inferior a' ? n.gte(decimal(c.upper)) : n.gt(decimal(c.upper))))
    ? 'Divergência · revisão técnica'
    : 'Dentro do intervalo configurado'
}
