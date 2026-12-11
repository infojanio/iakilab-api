import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { AppError } from '../../domain.js'

const Decimal = Prisma.Decimal.clone({ precision: 40 })
export const pigmentMethod = {
  version: 'pigments-labmoura-v1-homologation',
  extractMl: '3', pathCm: '1', coefficient: '26.7', quotient: '1.7',
  minimumAbsorbance: '0.1', maximumAbsorbance: '1.0', spreadsheetDilution: '10',
} as const

const absorbance = z.string().regex(/^-?\d{1,9}(\.\d{1,12})?$/).nullable().optional()
const positive = z.string().regex(/^\d{1,9}(\.\d{1,12})?$/)
const readings = z.object({
  before664: absorbance, before750: absorbance, after665: absorbance, after750: absorbance,
}).strict()
export const pigmentEntries = z.object({
  volumeMl: positive.nullable().optional(),
  original: readings,
  dilution: z.object({ factor: positive.nullable().optional(), readings }).strict().nullable().optional(),
}).strict()
export type PigmentEntries = z.infer<typeof pigmentEntries>
const readingNames = ['before664', 'before750', 'after665', 'after750'] as const

type PigmentProfile = { [K in keyof typeof pigmentMethod]: string }

export function calculatePigments(entries: PigmentEntries, mode: 'operational' | 'spreadsheet' = 'operational',
  method: PigmentProfile = pigmentMethod, decimals = 2) {
  const volume = entries.volumeMl == null ? null : new Decimal(entries.volumeMl)
  if (volume?.lte(0)) throw new AppError(422, 'PIGMENT_VOLUME_POSITIVE')
  if (mode === 'spreadsheet' && entries.dilution) throw new AppError(422, 'PIGMENT_SPREADSHEET_ORIGINAL_ONLY')
  const threshold = new Decimal(method.maximumAbsorbance)
  const originalHigh = entries.original.before664 != null && new Decimal(entries.original.before664).gt(threshold)
  const factorText = entries.dilution ? entries.dilution.factor : mode === 'spreadsheet' && originalHigh
    ? method.spreadsheetDilution : '1'
  const factor = factorText == null ? null : new Decimal(factorText)
  if (entries.dilution && factor?.lte(1)) throw new AppError(422, 'PIGMENT_DILUTION_FACTOR')
  const selected = entries.dilution?.readings ?? entries.original
  const missing = [
    ...(volume ? [] : ['volumeMl']),
    ...(factor ? [] : ['dilution.factor']),
    ...readingNames.filter(name => entries.original[name] == null).map(name => 'original.' + name),
    ...(entries.dilution ? readingNames.filter(name => selected[name] == null).map(name => 'dilution.' + name) : []),
  ]
  const occurrences: string[] = []
  const alerts: { reading: 'before664'; source: string; value: string; range: 'LOW' | 'HIGH' }[] = []
  for (const [source, value] of [['original', entries.original.before664], ['dilution', entries.dilution?.readings.before664]] as const) {
    if (value == null) continue
    const reading = new Decimal(value)
    const range = reading.lt(method.minimumAbsorbance) ? 'LOW' : reading.gt(threshold) ? 'HIGH' : null
    if (range) alerts.push({ reading: 'before664', source, value, range })
  }

  const decimal = (name: typeof readingNames[number]) => selected[name] == null ? null : new Decimal(selected[name])
  const before664 = decimal('before664')
  const before750 = decimal('before750')
  const after665 = decimal('after665')
  const after750 = decimal('after750')
  const a = before664 && before750 ? Decimal.max(0, before664).minus(before750) : null
  const d = after665 && after750 ? after665.minus(after750) : null
  const v2 = volume?.div(1000)
  const k = v2 ? new Decimal(method.coefficient).times(method.extractMl).div(v2.times(method.pathCm)) : null
  const chlorophyll = a && d && k && factor && !missing.length ? k.times(a.minus(d)).times(factor) : null
  const pheophytin = a && d && k && factor && !missing.length ? k.times(d.times(method.quotient).minus(a)).times(factor) : null
  if (before664?.lt(0)) occurrences.push('BEFORE_664_CLAMPED')
  if (a?.lte(0)) occurrences.push('A_NON_POSITIVE')
  if (d?.lte(0)) occurrences.push('D_NON_POSITIVE')
  if (chlorophyll?.lt(0)) occurrences.push('CHLOROPHYLL_NEGATIVE')
  if (pheophytin?.lt(0)) occurrences.push('PHEOPHYTIN_NEGATIVE')
  const result = (raw: Prisma.Decimal | null, forceZero = false) => {
    const reportable = raw && (forceZero ? new Decimal(0) : Decimal.max(0, raw))
    return {
      raw: raw?.toString() ?? null, reportable: reportable?.toString() ?? null,
      display: reportable?.toFixed(decimals).replace('.', ',') ?? null, unit: 'µg/L',
    }
  }
  return {
    mode, method, entries, readingsUsed: selected, dilutionFactor: factor?.toString() ?? null, missing, alerts, occurrences,
    corrected: { a: a?.toString() ?? null, d: d?.toString() ?? null, v2: v2?.toString() ?? null, k: k?.toString() ?? null },
    chlorophyll: result(chlorophyll, Boolean(a?.lte(0) || d?.lte(0))),
    pheophytin: result(pheophytin),
  }
}

export type PigmentCalculation = ReturnType<typeof calculatePigments>
