import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { AppError } from '../../domain.js'

const Decimal = Prisma.Decimal.clone({ precision: 40 })

export const chargeUnit = 'cmolc/dm³'
export const soilFields = ['Ca', 'Mg', 'K', 'Na', 'H + Al', 'Al'] as const
export type SoilField = typeof soilFields[number]

const entry = z.object({
  value: z.string().regex(/^\d{1,12}(\.\d{1,12})?$/),
  unit: z.enum([chargeUnit, 'mg/dm³']),
}).strict().nullable()
export const soilEntries = z.partialRecord(z.enum(soilFields), entry)
export type SoilEntries = z.infer<typeof soilEntries>

export function calculateSoil(original: SoilEntries, massMethodValidated = false) {
  const normalized = new Map<SoilField, Prisma.Decimal>()
  const conversions: { field: SoilField; divisor: number }[] = []
  const missing = soilFields.filter(field => !original[field])

  for (const field of soilFields) {
    const input = original[field]
    if (!input) continue
    const value = new Decimal(input.value)
    if (input.unit === chargeUnit) {
      normalized.set(field, value)
      continue
    }
    const divisor = field === 'K' ? 391 : field === 'Na' ? 230 : undefined
    if (!divisor || !massMethodValidated) throw new AppError(422, 'SOIL_UNIT_UNSUPPORTED')
    normalized.set(field, value.div(divisor))
    conversions.push({ field, divisor })
  }

  const results: {
    label: string
    unit: string
    formula: string
    operands: Record<string, string | null>
    value: string | null
    display: string | null
    reason: 'PENDING_INPUT' | 'ZERO_DENOMINATOR' | null
  }[] = []

  function result(label: string, formula: string, operands: Record<string, Prisma.Decimal | undefined>, denominator?: string) {
    const values = Object.values(operands)
    const divisor = denominator === undefined ? undefined : operands[denominator]
    const reason = values.some(value => value === undefined) ? 'PENDING_INPUT'
      : divisor?.isZero() ? 'ZERO_DENOMINATOR' : null
    const value = reason ? undefined : divisor
      ? values[0]!.times(100).div(divisor)
      : values.reduce<Prisma.Decimal>((sum, item) => sum.plus(item!), new Decimal(0))
    results.push({
      label, unit: denominator ? '%' : chargeUnit, formula,
      operands: Object.fromEntries(Object.entries(operands).map(([key, item]) => [key, item?.toString() ?? null])),
      value: value?.toString() ?? null,
      display: value?.toFixed(denominator ? 2 : 1).replace('.', ',') ?? null,
      reason,
    })
    return value
  }

  const Ca = normalized.get('Ca')
  const Mg = normalized.get('Mg')
  const K = normalized.get('K')
  const Na = normalized.get('Na')
  const Al = normalized.get('Al')
  const acidity = normalized.get('H + Al')
  const SB = result('SB', 'Ca + Mg + K + Na', { Ca, Mg, K, Na })
  const T = result('CTC a pH 7 (T)', 'SB + (H + Al)', { SB, 'H + Al': acidity })
  const t = result('CTC efetiva (t)', 'SB + Al', { SB, Al })
  result('V', '100 × SB / T', { SB, T }, 'T')
  result('m', '100 × Al / t', { Al, t }, 't')
  for (const [field, value] of [['Ca', Ca], ['Mg', Mg], ['K', K], ['H + Al', acidity]] as const) {
    result(field + ' / T', '100 × (' + field + ') / T', { [field]: value, T }, 'T')
  }

  return {
    version: 'soil-charge-v1',
    original,
    normalized: Object.fromEntries([...normalized].map(([field, value]) => [field, value.toString()])),
    conversions, missing, results,
  }
}

export type SoilCalculation = ReturnType<typeof calculateSoil>
