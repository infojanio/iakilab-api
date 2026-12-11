import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { AppError } from '../../domain.js'

const Decimal = Prisma.Decimal.clone({ precision: 40, rounding: Prisma.Decimal.ROUND_HALF_UP })

export const chargeUnit = 'cmolc/dm³'
export const soilFields = ['Ca', 'Mg', 'K', 'Na', 'H + Al', 'Al'] as const
export type SoilField = typeof soilFields[number]

const entry = z.object({
  value: z.string().regex(/^\d{1,12}(\.\d{1,12})?$/),
  unit: z.enum([chargeUnit, 'mg/dm³', 'mg/cm³']),
  qualifier: z.enum(['<', '≤', '>', '≥']).optional(),
}).strict().nullable()
export const soilEntries = z.partialRecord(z.enum(soilFields), entry)
export type SoilEntries = z.infer<typeof soilEntries>

export function soilMethod(includeSodium = true, massMethodValidated = false) {
  return {
    version: 'soil-charge-v2-na-' + (includeSodium ? 'included' : 'excluded') +
      (massMethodValidated ? '-mass-validated' : '-charge-only'),
    includeSodium, massMethodValidated,
    chargeDecimals: 2, ratioDecimals: 2, percentDecimals: 2,
    state: 'HOMOLOGATION',
  } as const
}

export function calculateSoil(original: SoilEntries, massMethodValidated = false, includeSodium = true, precision = 2) {
  const method = { ...soilMethod(includeSodium, massMethodValidated),
    chargeDecimals: precision, ratioDecimals: precision, percentDecimals: precision }
  const normalized = new Map<SoilField, Prisma.Decimal>()
  const conversions: { field: SoilField; divisor: number }[] = []
  const required = soilFields.filter(field => includeSodium || field !== 'Na')
  const missing = required.filter(field => !original[field])
  const qualified = required.filter(field => original[field]?.qualifier)

  for (const field of soilFields) {
    const input = original[field]
    if (!input) continue
    if (input.unit === 'mg/cm³') throw new AppError(422, 'SOIL_UNIT_CLARIFICATION')
    const divisor = input.unit === chargeUnit ? 1 : field === 'K' ? 391 : field === 'Na' ? 230 : undefined
    if (!divisor || (divisor !== 1 && !massMethodValidated)) throw new AppError(422, 'SOIL_UNIT_UNSUPPORTED')
    if (input.qualifier) continue
    normalized.set(field, new Decimal(input.value).div(divisor))
    if (divisor !== 1) conversions.push({ field, divisor })
  }

  type Reason = 'PENDING_INPUT' | 'ZERO_DENOMINATOR' | 'QUALIFIED_INPUT'
  type Operand = { value?: Prisma.Decimal; reason?: Reason }
  const results: {
    label: string
    unit: string
    formula: string
    operands: Record<string, string | null>
    value: string | null
    display: string | null
    reason: Reason | null
  }[] = []
  function input(field: SoilField): Operand {
    const value = normalized.get(field)
    return value !== undefined ? { value } : { reason: original[field]?.qualifier ? 'QUALIFIED_INPUT' : 'PENDING_INPUT' }
  }
  function result(label: string, formula: string, operands: Record<string, Operand>, kind: 'charge' | 'percent' | 'ratio' = 'charge'): Operand {
    const values = Object.values(operands)
    const [left, right] = values
    const issue = values.some(item => item.reason === 'QUALIFIED_INPUT') ? 'QUALIFIED_INPUT'
      : values.some(item => !item.value) ? 'PENDING_INPUT'
      : kind !== 'charge' && right.value?.isZero() ? 'ZERO_DENOMINATOR' : null
    const value = issue ? undefined : kind === 'charge'
      ? values.reduce<Prisma.Decimal>((sum, item) => sum.plus(item.value!), new Decimal(0))
      : left.value!.times(kind === 'percent' ? 100 : 1).div(right.value!)
    const decimals = kind === 'charge' ? method.chargeDecimals : kind === 'percent' ? method.percentDecimals : method.ratioDecimals
    results.push({
      label, unit: kind === 'charge' ? chargeUnit : kind === 'percent' ? '%' : '',
      formula, operands: Object.fromEntries(Object.entries(operands).map(([key, item]) => [key, item.value?.toString() ?? null])),
      value: value?.toString() ?? null, display: value?.toFixed(decimals).replace('.', ',') ?? null, reason: issue,
    })
    return issue ? { reason: issue } : { value }
  }

  const Ca = input('Ca')
  const Mg = input('Mg')
  const K = input('K')
  const Al = input('Al')
  const acidity = input('H + Al')
  const SB = result('SB', includeSodium ? 'Ca + Mg + K + Na' : 'Ca + Mg + K',
    { Ca, Mg, K, ...(includeSodium && { Na: input('Na') }) })
  const T = result('CTC a pH 7 (T)', 'SB + (H + Al)', { SB, 'H + Al': acidity })
  const t = result('CTC efetiva (t)', 'SB + Al', { SB, Al })
  result('V', '100 × SB / T', { SB, T }, 'percent')
  result('m', '100 × Al / t', { Al, t }, 'percent')
  for (const [field, value] of [['Ca', Ca], ['Mg', Mg], ['K', K], ['H + Al', acidity]] as const) {
    result(field + ' / T', '100 × (' + field + ') / T', { [field]: value, T }, 'percent')
  }
  result('Ca + Mg', 'Ca + Mg', { Ca, Mg })
  result('Ca / Mg', 'Ca / Mg', { Ca, Mg }, 'ratio')

  return {
    version: method.version, method, original,
    origin: Object.fromEntries(soilFields.filter(field => original[field]).map(field => [field, 'MANUAL'])),
    normalized: Object.fromEntries([...normalized].map(([field, value]) => [field, value.toString()])),
    conversions, missing, qualified, results,
  }
}

export type SoilCalculation = ReturnType<typeof calculateSoil>
