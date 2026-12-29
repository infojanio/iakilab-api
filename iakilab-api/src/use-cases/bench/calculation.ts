import { requiredInputs } from './soil-planning.js'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { AppError } from '../../domain.js'
import {
  calculateSoil,
  chargeUnit,
  soilEntries,
  soilFields,
} from '../soil-analysis/calculate.js'
import {
  calculatePigments,
  pigmentEntries,
  pigmentMethod,
} from '../pigment-analysis/calculate.js'

const Decimal = Prisma.Decimal.clone({
  precision: 40,
  rounding: Prisma.Decimal.ROUND_HALF_UP,
})
const label = z.string().trim().min(1).max(120)
const key = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/)
const decimal = z.string().regex(/^-?\d{1,9}(\.\d{1,12})?$/)
const analyticalLimit = decimal.refine(value => !value.startsWith('-'))
const common = {
  formulaNote: z.string().trim().min(1).max(500).optional(),
  qualityControl: z.string().trim().min(1).max(500).optional(),
  templateId: key.optional(),
  name: label,
  reference: label,
  criteria: label,
  decimals: z.number().int().min(0).max(8),
}
const field = z
  .object({
    key,
    label,
    unit: z.string().max(40),
    detectionLimit: analyticalLimit.optional(),
    quantificationLimit: analyticalLimit.optional(),
    required: z.boolean(),
    expression: z
      .enum(['NUMERIC', 'LIMIT', 'VISUAL', 'PRESENCE', 'NMP', 'UFC'])
      .optional(),
    volume: z.string().trim().min(1).max(24).optional(),
    precision: z.number().int().min(0).max(8).optional(),
    group: z.enum(['PHYSICOCHEMICAL', 'BACTERIOLOGICAL']).optional(),
    reference: z.string().trim().max(120).optional(),
    referenceA: z.string().trim().max(120).optional(),
    referenceB: z.string().trim().max(120).optional(),
    method: z.string().trim().max(120).optional(),
    alternativeUnit: z.string().max(40).optional(),
    dualUnit: z.boolean().optional(),
    decimals: z.number().int().min(0).max(8).optional(),
  })
  .strict()
  .refine((row) => {
    if (row.detectionLimit || row.quantificationLimit) {
      if (row.expression === 'VISUAL' || row.expression === 'PRESENCE') return false
      if (row.detectionLimit && row.quantificationLimit &&
          new Decimal(row.detectionLimit).gt(row.quantificationLimit)) return false
    }
    if (row.expression === 'PRESENCE')
      return (
        row.group === 'BACTERIOLOGICAL' &&
        !!row.volume &&
        row.unit === row.volume
      )
    if (row.expression === 'NMP' || row.expression === 'UFC')
      return (
        row.group === 'BACTERIOLOGICAL' &&
        !!row.volume &&
        row.unit === row.expression + '/' + row.volume
      )
    return true
  })
export const maxBenchParameters = 80
export const definitionSchema = z.discriminatedUnion('kind', [
  z
    .object({
      ...common,
      kind: z.literal('DIRECT'),
      reportPanel: z
        .enum(['TREATED_WATER', 'SOIL_PRIMARY', 'WATER'])
        .optional(),
      parameters: z
        .array(field)
        .min(1)
        .max(maxBenchParameters)
        .refine(
          (rows) =>
            new Set(rows.map((row) => row.key)).size === rows.length &&
            new Set(rows.map((row) => JSON.stringify([row.label, row.unit])))
              .size === rows.length,
        ),
    })
    .strict(),
  z
    .object({
      ...common,
      kind: z.literal('SOIL'),
      sodium: z.boolean(),
      massUnits: z.boolean(),
      ratios: z.boolean(),
    })
    .strict(),
  z
    .object({
      ...common,
      kind: z.literal('PIGMENTS'),
      minimum: decimal,
      maximum: decimal,
      acceptOutOfRange: z.boolean(),
    })
    .strict()
    .refine(
      (value) =>
        new Decimal(value.minimum).gte(0) &&
        new Decimal(value.minimum).lt(value.maximum),
    ),
])
export type Definition = z.infer<typeof definitionSchema>
const treatedWaterParameters = [
  ['freeChlorine', 'Cloro residual livre', 'mg/L'],
  ['totalChlorine', 'Cloro residual total', 'mg/L'],
  ['fluoride', 'Fluoreto', 'mg/L'],
  ['turbidity', 'Turbidez', 'uT'],
  ['apparentColor', 'Cor aparente', 'uH'],
  ['ph', 'pH', ''],
  ['waterTemperature', 'Temperatura da água', '°C'],
  ['alkalinity', 'Alcalinidade total', 'mg/L CaCO₃'],
  ['totalIron', 'Ferro total', 'mg/L Fe'],
  ['aluminium', 'Alumínio', 'mg/L Al'],
  ['hardness', 'Dureza total', 'mg/L CaCO₃'],
  ['oxygenConsumed', 'Matéria orgânica por oxigênio consumido', 'mg/L O₂'],
  ['chloride', 'Cloretos', 'mg/L Cl'],
  ['carbonDioxide', 'Gás carbônico', 'mg/L CO₂'],
  ['tds', 'Sólidos totais dissolvidos', 'mg/L'],
  ['nitrate', 'Nitrato', 'mg/L N-NO₃'],
  ['nitrite', 'Nitrito', 'mg/L N-NO₂'],
  ['ammonia', 'Amônia', 'mg/L N-NH₃'],
  ['calcium', 'Cálcio', 'mg/L Ca'],
  ['magnesium', 'Magnésio', 'mg/L Mg'],
  ['conductivity', 'Condutividade', 'µS/cm'],
  ['manganese', 'Manganês', 'mg/L Mn'],
  ['sulfate', 'Sulfato', 'mg/L SO₄'],
  ['totalColiforms', 'Coliformes totais', ''],
  ['thermotolerantColiforms', 'Coliformes termotolerantes', ''],
  ['ecoli', 'Escherichia coli', ''],
] as const
const bacteriological = new Set([
  'totalColiforms',
  'thermotolerantColiforms',
  'ecoli',
])
const treatedWaterPanel: Definition = {
  kind: 'DIRECT',
  reportPanel: 'TREATED_WATER',
  name: 'Água para consumo e poços',
  reference: 'Registro de resultados finais',
  criteria: 'Conferir método executado, unidade e origem por parâmetro.',
  decimals: 2,
  parameters: treatedWaterParameters.map(([key, label, unit]) => ({
    key,
    label,
    unit,
    required: key !== 'totalChlorine',
    group: bacteriological.has(key) ? 'BACTERIOLOGICAL' : 'PHYSICOCHEMICAL',
  })),
}
const soilPrimary: Definition = {
  kind: 'DIRECT',
  reportPanel: 'SOIL_PRIMARY',
  name: 'Análise de solo — LabMoura',
  reference: 'Procedimento de solo a confirmar',
  criteria:
    'Registro de resultados primários. Conferir unidade, método e precisão.',
  decimals: 2,
  parameters: [
    { key: 'soil-0', label: 'pH (CaCl₂)', unit: '', required: true },
    { key: 'soil-1', label: 'C.E.', unit: 'µS/cm', required: true },
    { key: 'soil-2', label: 'Ca', unit: chargeUnit, required: true },
    { key: 'soil-3', label: 'Mg', unit: chargeUnit, required: true },
    { key: 'soil-5', label: 'Al', unit: chargeUnit, required: true },
    { key: 'soil-6', label: 'H + Al', unit: chargeUnit, required: true },
    { key: 'soil-8', label: 'P (Mehlich I)', unit: 'mg/dm³', required: true },
    {
      key: 'soil-9',
      label: 'K',
      unit: chargeUnit,
      alternativeUnit: 'mg/dm³',
      decimals: 3,
      required: true,
    },
    {
      key: 'soil-11',
      label: 'Mat. orgânica',
      unit: '%',
      alternativeUnit: 'g/kg',
      required: true,
    },
    {
      key: 'soil-14',
      label: 'C.O.T.',
      unit: '%',
      alternativeUnit: 'g/kg',
      required: true,
    },
    {
      key: 'soil-23',
      label: 'Argila',
      unit: '%',
      alternativeUnit: 'g/kg',
      required: true,
    },
    {
      key: 'soil-25',
      label: 'Silte',
      unit: '%',
      alternativeUnit: 'g/kg',
      required: true,
    },
    {
      key: 'soil-27',
      label: 'Areia',
      unit: '%',
      alternativeUnit: 'g/kg',
      required: true,
    },
    ...[
      ['soil-4', 'Ca + Mg', chargeUnit],
      ['soil-36', 'CTC efetiva', chargeUnit],
      ['soil-10', 'K', 'mg/dm³'],
      ['soil-12', 'Mat. orgânica', 'g/kg'],
      ['soil-13', 'SB', chargeUnit],
      ['soil-15', 'C.O.T.', 'g/kg'],
      ['soil-16', 'Saturação por Al (m%)', '%'],
      ['soil-17', 'Saturação por bases (V%)', '%'],
      ['soil-18', 'Ca/Mg', ''],
      ['soil-19', 'Ca/CTC', '%'],
      ['soil-20', 'Mg/CTC', '%'],
      ['soil-21', '(H + Al)/CTC', '%'],
      ['soil-22', 'K/CTC', '%'],
      ['soil-24', 'Argila', 'g/kg'],
      ['soil-26', 'Silte', 'g/kg'],
      ['soil-28', 'Areia', 'g/kg'],
    ].map(([key, label, unit]) => ({ key, label, unit, required: false })),
    ...['S–SO₄', 'B', 'Cu', 'Fe', 'Mn', 'Zn', 'Na'].map((label, index) => ({
      key: 'soil-' + (29 + index),
      label,
      unit: 'mg/dm³',
      required: true,
    })),
  ],
}
const secondSoilKey: Record<string, string> = {
  'soil-9': 'soil-10',
  'soil-11': 'soil-12',
  'soil-14': 'soil-15',
  'soil-23': 'soil-24',
  'soil-25': 'soil-26',
  'soil-27': 'soil-28',
}
function waterTemplate(
  name: string,
  rows: readonly (readonly [string, string, string])[],
): Definition {
  return {
    kind: 'DIRECT',
    reportPanel: 'WATER',
    name,
    reference: 'Procedimento local a confirmar',
    criteria: 'Conferir o resultado final conforme o procedimento aprovado.',
    decimals: 2,
    parameters: rows.map(([key, label, unit]) => ({
      key,
      label,
      unit,
      required: key !== 'freeChlorine',
      expression: 'LIMIT',
      group: 'PHYSICOCHEMICAL',
    })),
  }
}
const well = waterTemplate('Água para consumo e poços', [
  ...[
    'ph',
    'turbidity',
    'apparentColor',
    'conductivity',
    'nitrate',
    'totalIron',
    'manganese',
    'freeChlorine',
  ].map((key) => treatedWaterParameters.find((row) => row[0] === key)!),
])
const effluent = waterTemplate('Efluentes de rotina', [
  ['ph', 'pH', ''],
  ['waterTemperature', 'Temperatura', '°C'],
  ['bod', 'DBO₅,₂₀', 'mg/L O₂'],
  ['cod', 'DQO', 'mg/L O₂'],
  ['tss', 'Sólidos suspensos totais', 'mg/L'],
  ['settleable', 'Sólidos sedimentáveis', 'mL/L'],
  ['oilGrease', 'Óleos e graxas', 'mg/L'],
])
const microbiology: Definition = {
  kind: 'DIRECT',
  reportPanel: 'WATER',
  name: 'Microbiologia de água',
  reference: 'Procedimento local a confirmar',
  criteria: 'Conferir expressão, unidade e volume de referência.',
  decimals: 0,
  parameters: treatedWaterParameters
    .filter(([key]) => key === 'totalColiforms' || key === 'ecoli')
    .map(([key, label]) => ({
      key,
      label,
      unit: '100 mL',
      volume: '100 mL',
      required: true,
      expression: 'PRESENCE',
      group: 'BACTERIOLOGICAL',
    })),
}
export const templates: Definition[] = [
  {
    kind: 'DIRECT',
    name: 'Leitura direta',
    reference: 'Procedimento local',
    criteria: 'Revisar identificação, unidade e leitura.',
    decimals: 2,
    parameters: [
      { key: 'ph', label: 'pH', unit: '', required: true },
      {
        key: 'conductivity',
        label: 'Condutividade',
        unit: 'µS/cm',
        required: true,
      },
    ],
  },
  {
    kind: 'SOIL',
    name: 'Indicadores de fertilidade',
    reference: 'Planilha de cálculos químicos do LabMoura',
    criteria: 'Confirmar Na, unidades e arredondamento.',
    decimals: 2,
    sodium: true,
    massUnits: false,
    ratios: true,
  },
  {
    kind: 'PIGMENTS',
    name: 'Clorofila a e feofitina a',
    reference: 'ABEL F · LabMoura',
    criteria: 'Confirmar coeficientes, faixa e apresentação de negativos.',
    decimals: 2,
    minimum: '0.1',
    maximum: '1',
    acceptOutOfRange: false,
  },
  treatedWaterPanel,
  soilPrimary,
  { ...well, templateId: 'well' },
  { ...microbiology, templateId: 'microbiology' },
  { ...effluent, templateId: 'effluent' },
  {
    ...soilPrimary,
    templateId: 'soilPrimary',
    name: 'Fertilidade do solo · primários',
    parameters: soilPrimary.parameters.filter((p) => p.required),
  },
  {
    kind: 'SOIL',
    templateId: 'fertility',
    name: 'Fertilidade do solo · indicadores',
    reference: 'Procedimento local a confirmar',
    criteria: 'Conferir origem, unidades e arredondamento.',
    decimals: 2,
    sodium: true,
    massUnits: true,
    ratios: true,
  },
]
export const readingsSchema = z
  .object({
    environment:z.enum(['lentic','intermediate','lotic']).optional(),
    cells: z.record(z.string().max(40), z.string().trim().max(55)),
    date: z.union([z.iso.date(), z.literal('')]),
    notes: z.string().max(2000),
    soilSource: z
      .object({ assayId: z.uuid(), revision: z.number().int().positive() })
      .strict()
      .optional(),
    details: z
      .record(
        key,
        z
          .object({
            method: z.string().trim().max(120),
            executedMethodId:z.uuid().optional(),
            changeReason:z.string().trim().max(500).optional(),
            unit: z.string().trim().max(40),
            date: z.union([z.iso.date(), z.literal('')]),
            origin: z.enum(['INSTRUMENT', 'FIELD', 'WORKSHEET', 'BENCH']),
            reason: z.string().trim().max(500).optional(),
            deviceId:z.uuid().optional(),
            batchCode:z.string().trim().max(80).optional(),
            sourceId: z.string().max(60).optional(),
          })
          .strict(),
      )
      .optional(),
  })
  .strict()
  .refine(
    (value) =>
      Object.keys(value.cells).length <= maxBenchParameters &&
      Object.keys(value.details ?? {}).length <= maxBenchParameters,
  )
export type Readings = z.infer<typeof readingsSchema>
export type BenchResult = {
  inputKey?:string
  key: string
  label: string
  unit: string
  raw: string | null
  display: string | null
  reason?: string
  group?: 'PHYSICOCHEMICAL' | 'BACTERIOLOGICAL' | 'SOIL'
  method?: string
  assayDate?: string
  evaluation?: string
  reference?: string
  origin?: string
  sourceId?: string
  disposition?: string
}
export const matrix = (method: Definition) =>
  method.kind === 'SOIL' ||
  (method.kind === 'DIRECT' && method.reportPanel === 'SOIL_PRIMARY')
    ? 'SOIL'
    : 'WATER'

const spectra = [
  ['before664', '664 nm antes'],
  ['before750', '750 nm antes'],
  ['after665', '665 nm depois'],
  ['after750', '750 nm depois'],
] as const

export function benchFields(method: Definition): z.infer<typeof field>[] {
  if (method.kind === 'DIRECT') return method.parameters
  if (method.kind === 'SOIL')
    return soilFields.map((name, index) => ({
      key: 'soil' + index,
      label: name,
      unit: chargeUnit,
      required: name !== 'Na' || method.sodium,
      ...(method.massUnits &&
        (name === 'K' || name === 'Na') && { alternativeUnit: 'mg/dm³' }),
    }))
  return [
    ...spectra.map(([key, label]) => ({
      key,
      label,
      unit: 'Abs',
      required: true,
    })),
    { key: 'volume', label: 'Volume filtrado', unit: 'mL', required: true },
    { key: 'extract', label: 'Volume do extrato', unit: 'mL', required: true },
    { key: 'path', label: 'Caminho óptico', unit: 'cm', required: true },
    {
      key: 'factor',
      label: 'Fator efetivamente aplicado',
      unit: '',
      required: true,
    },
  ]
}

export function calculateBench(
  method: Definition,
  readings: Readings,
  parameterKeys: string[] = [],
  configuring = false,
) {
  const inputs=method.kind==='SOIL'?requiredInputs(parameterKeys,method.sodium):new Set(parameterKeys)
  const fields = benchFields(method).filter(
    (field) => !parameterKeys.length || method.kind==='PIGMENTS' || inputs.has(field.key),
  )
  const panel = method.kind === 'DIRECT' && method.reportPanel
  type Cell = {
    value: string
    unit: string
    qualifier?: '<' | '>' | '≤' | '≥'
    origin: 'MANUAL'
  }
  const cells: Partial<Record<string, Cell>> = Object.create(null)
  const errors: Record<string, string> = Object.create(null)
  const missing: string[] = []
  const results: BenchResult[] = []
  const alerts: string[] = []
  let memory: object = {}
  for (const unknown of new Set([
    ...Object.keys(readings.cells),
    ...Object.keys(readings.details ?? {}),
  ]))
    if (!fields.some((item) => item.key === unknown))
      errors[unknown] = 'Campo desconhecido'
  if (panel) {
    const conversions: {
      key: string
      originalUnit: string
      originalValue: string
      reportUnit: string
      factor: string
      decimals: number
    }[] = []
    const reportedSoilKeys = new Set(
      fields
        .filter((field) => readings.cells[field.key])
        .map((field) => field.key),
    )
    for (const field of fields) {
      const entered = Object.hasOwn(readings.cells, field.key)
        ? readings.cells[field.key]
        : undefined
      const detail =
        readings.details && Object.hasOwn(readings.details, field.key)
          ? readings.details[field.key]
          : undefined
      if (!entered) {
        if (field.required || parameterKeys.includes(field.key))
          missing.push(field.key)
        continue
      }
      const notPerformed = /^não realizado$/iu.test(entered)
      const belowLQ = field.expression === 'LIMIT' && /^(?:<\s*L[QD]|ND|Não detectado)$/i.test(entered)
      const visual = field.expression === 'VISUAL' && /^visualmente (ausente|presente)$/iu.test(entered)
      const qualitative = /^(ausente|presente)$/iu.test(entered)
      const numeric = /^([<>≤≥])?\s*(-?\d{1,9}(?:[.,]\d{1,12})?)$/.exec(entered)
      if (field.expression && !notPerformed && !belowLQ) {
        const valid =
          field.expression === 'VISUAL' ? visual : field.expression === 'PRESENCE'
            ? qualitative
            : numeric &&
              (field.expression !== 'NUMERIC' || !numeric[1]) &&
              (!['NMP', 'UFC'].includes(field.expression) ||
                !numeric[2].startsWith('-'))
        if (!valid)
          errors[field.key] = 'Expressão incompatível com a versão do método'
      }
      if (panel === 'WATER' && detail && detail.unit !== field.unit)
        errors[field.key] = 'Use a unidade aprovada'
      if (
        panel === 'SOIL_PRIMARY' &&
        detail?.unit &&
        ![field.unit, field.alternativeUnit].includes(detail.unit)
      )
        errors[field.key] = 'Unidade incompatível com a versão deste parâmetro'
      if (
        !numeric && !visual && !belowLQ &&
        !notPerformed &&
        !(qualitative && field.group === 'BACTERIOLOGICAL')
      )
        errors[field.key] = 'Informe um valor, qualificador ou condição válida'
      if (
        !configuring &&
        !notPerformed &&
        (!detail?.date ||
          !detail.method ||
          (!field.unit &&
            !detail.unit &&
            panel === 'TREATED_WATER' &&
            field.key !== 'ph' &&
            !qualitative))
      ) {
        missing.push(field.key)
        alerts.push(
          field.label +
            ' · Informe a data, o método executado e a unidade quando aplicável.',
        )
      }
      if (!configuring && notPerformed && !detail?.reason) {
        missing.push(field.key)
        alerts.push(field.label + ' · Informe o motivo de não realização.')
      }
      const display = errors[field.key]
        ? null
        : notPerformed
          ? 'Não realizado'
          : belowLQ ? entered.toUpperCase().replace(/^<\s*/, '< ') : visual ? entered : qualitative
            ? entered.toLowerCase() === 'ausente'
              ? 'Ausente'
              : 'Presente'
            : [
                numeric?.[1],
                numeric && field.precision !== undefined && !numeric[1]
                  ? new Decimal(numeric[2].replace(',', '.'))
                      .toFixed(field.precision)
                      .replace('.', ',')
                  : numeric?.[2].replace('.', ','),
              ]
                .filter(Boolean)
                .join(' ')
      const unit = detail?.unit || field.unit
      const alternateKey =
        panel === 'SOIL_PRIMARY' ? secondSoilKey[field.key] : undefined
      const massPair =
        field.key === 'soil-9'
          ? field.unit === chargeUnit && field.alternativeUnit === 'mg/dm³'
          : field.unit === '%' && field.alternativeUnit === 'g/kg'
      if (
        panel === 'SOIL_PRIMARY' &&
        field.dualUnit &&
        (!alternateKey || !massPair)
      )
        errors[field.key] =
          'Confira o par de unidades do procedimento antes da conversão'
      const reportKey =
        alternateKey && unit === field.alternativeUnit
          ? alternateKey
          : field.key
      if (reportKey !== field.key && reportedSoilKeys.has(reportKey))
        errors[field.key] = 'Informe esta unidade em apenas um dos campos'
      results.push({
        key: reportKey,
        inputKey: field.key,
        label: field.label,
        unit,
        raw: numeric?.[2].replace(',', '.') ?? null,
        display: errors[field.key] ? null : display,
        method: detail?.method || '',
        assayDate: detail?.date,
        group:
          panel === 'SOIL_PRIMARY'
            ? 'SOIL'
            : (field.group ?? 'PHYSICOCHEMICAL'),
        reference: [
          field.reference,
          field.group === 'BACTERIOLOGICAL' &&
            field.referenceA &&
            'Critério A: ' + field.referenceA,
          field.group === 'BACTERIOLOGICAL' &&
            field.referenceB &&
            'Critério B: ' + field.referenceB,
        ]
          .filter(Boolean)
          .join(' · '),
        origin: detail?.origin,
        sourceId: detail?.sourceId,
        disposition: notPerformed ? detail?.reason : undefined,
      })
      if (
        alternateKey &&
        field.dualUnit &&
        field.alternativeUnit &&
        numeric &&
        !errors[field.key] &&
        (reportKey === alternateKey || !reportedSoilKeys.has(alternateKey))
      ) {
        const source = new Decimal(numeric[2].replace(',', '.'))
        const secondary = unit === field.alternativeUnit
        const factor = field.key === 'soil-9' ? 391 : 10
        const converted = secondary ? source.div(factor) : source.times(factor)
        const decimals =
          secondary || field.key !== 'soil-9'
            ? (field.decimals ?? method.decimals)
            : method.decimals
        const reportUnit = secondary ? field.unit : field.alternativeUnit
        conversions.push({
          key: field.key,
          originalValue: source.toString(),
          originalUnit: unit,
          reportUnit,
          factor: (secondary ? '÷ ' : '× ') + factor,
          decimals,
        })
        results.push({
          ...results[results.length - 1],
          key: secondary ? field.key : alternateKey,
          unit: reportUnit,
          raw: converted.toString(),
          display: [numeric[1], converted.toFixed(decimals).replace('.', ',')]
            .filter(Boolean)
            .join(' '),
        })
      }
      if (notPerformed && detail?.reason)
        alerts.push(field.label + ' · Não realizado: ' + detail.reason)
    }
    return {
      original: readings,
      cells: { ...cells },
      memory: { conversions },
      results,
      alerts,
      missing,
      errors: { ...errors },
      blocked: false,
    }
  }
  for (const field of fields) {
    const entered = Object.hasOwn(readings.cells, field.key)
      ? readings.cells[field.key]
      : undefined
    if (!entered) {
      if (field.required || parameterKeys.includes(field.key)) missing.push(field.key)
      continue
    }
    const match = /^([<>≤≥])?\s*(-?\d{1,9}(?:[.,]\d{1,12})?)(?:\s+(.+))?$/.exec(
      entered,
    )
    const unit = match?.[3] ?? field.unit
    if (
      !match ||
      (unit !== field.unit &&
        (!('alternativeUnit' in field) || unit !== field.alternativeUnit))
    ) {
      errors[field.key] = 'Valor ou unidade inválida'
      continue
    }
    const value = match[2].replace(',', '.')
    if (
      (method.kind === 'SOIL' && new Decimal(value).lt(0)) ||
      (method.kind === 'PIGMENTS' &&
        ['volume', 'extract', 'path', 'factor'].includes(field.key) &&
        new Decimal(value).lt(field.key === 'factor' ? 1 : '0.000000000001'))
    ) {
      errors[field.key] = 'Valor fora do domínio de cálculo'
      continue
    }
    const qualifier = match[1] as Cell['qualifier']
    cells[field.key] = {
      value,
      unit,
      ...(qualifier && { qualifier }),
      origin: 'MANUAL',
    }
  }
  if (method.kind === 'DIRECT') {
    if (!readings.date) missing.push('date')
    for (const field of method.parameters.filter(
      (item) => !parameterKeys.length || parameterKeys.includes(item.key),
    )) {
      const entry = cells[field.key]
      results.push({
        key: field.key,
        label: field.label,
        unit: field.unit,
        raw: entry?.value ?? null,
        display: entry
          ? entry.qualifier
            ? entry.qualifier + ' ' + entry.value.replace('.', ',')
            : new Decimal(entry.value)
                .toFixed(method.decimals)
                .replace('.', ',')
          : null,
        ...(!entry && { reason: 'Aguardando leitura' }),
      })
    }
  }
  if (method.kind === 'SOIL') {
    const soil = soilEntries.parse(
      Object.fromEntries(
        soilFields.flatMap((name, index) => {
          const entry = cells['soil' + index]
          return entry
            ? [
                [
                  name,
                  {
                    value: entry.value,
                    unit: entry.unit,
                    ...(entry.qualifier && { qualifier: entry.qualifier }),
                  },
                ],
              ]
            : []
        }),
      ),
    )
    const calculation = calculateSoil(
      soil,
      method.massUnits,
      method.sodium,
      method.decimals,
    )
    memory = calculation
    if (calculation.qualified.length)
      alerts.push(
        'Há resultados qualificados sem regra para uso em cálculo derivado.',
      )
    calculation.results.forEach((item, index) => {
      if(parameterKeys.length&&!parameterKeys.includes('index'+index))return
      if (!method.ratios && index >= 5 && index <= 8) return
      results.push({
        key: 'index' + index,
        label: item.label,
        unit: item.unit,
        raw: item.value,
        display:
          item.display ??
          (item.reason === 'ZERO_DENOMINATOR' ? 'Não calculável' : null),
        ...(item.reason ? { reason: item.reason } : {}),
      })
    })
  }
  if (method.kind === 'PIGMENTS') {
    const get = (key: string) =>
      cells[key]?.qualifier ? undefined : cells[key]?.value
    const factor = get('factor')
    const observed = Object.fromEntries(spectra.map(([key]) => [key, get(key)]))
    const usable = pigmentEntries.parse({
      volumeMl: get('volume'),
      original: observed,
    })
    const calculated = calculatePigments(
      usable,
      'operational',
      {
        ...pigmentMethod,
        extractMl: get('extract') ?? '1',
        pathCm: get('path') ?? '1',
        minimumAbsorbance: method.minimum,
        maximumAbsorbance: method.maximum,
      },
      method.decimals,
    )
    const complete = Boolean(get('extract') && get('path') && factor)
    for (const item of calculated.alerts)
      alerts.push('Absorbância a 664 nm fora da faixa · ' + item.range)
    for (const item of calculated.occurrences) alerts.push(item)
    for (const [key, label, item] of [
      ['chlorophyll', 'Clorofila a', calculated.chlorophyll],
      ['pheophytin', 'Feofitina a', calculated.pheophytin],
    ] as const) {
      if(parameterKeys.length&&!parameterKeys.includes(key))continue
      const raw =
        complete && item.raw !== null
          ? new Decimal(item.raw).times(factor!).toString()
          : null
      const display =
        complete && item.reportable !== null
          ? new Decimal(item.reportable)
              .times(factor!)
              .toFixed(method.decimals)
              .replace('.', ',')
          : null
      results.push({
        key,
        label,
        unit: item.unit,
        raw,
        display,
        ...(display === null && { reason: 'Aguardando leituras e fator' }),
      })
    }
    memory = {
      ...calculated,
      effectiveFactor: factor ?? null,
      readingsAlreadyDiluted: factor !== '1' && factor != null,
    }
  }
  if(method.kind==='SOIL'&&parameterKeys.length){
    const details=memory as ReturnType<typeof calculateSoil>
    details.missing=details.missing.filter(name=>inputs.has('soil'+soilFields.indexOf(name)))
    details.results=details.results.filter((_,i)=>parameterKeys.includes('index'+i))
  }
  const blocked =
    (method.kind === 'SOIL' &&
      (memory as ReturnType<typeof calculateSoil>).qualified.length > 0) ||
    (method.kind === 'PIGMENTS' &&
      Object.values(cells).some((value) => Boolean(value?.qualifier))) ||
    (method.kind === 'PIGMENTS' &&
      !method.acceptOutOfRange &&
      alerts.some((value) => value.includes('fora da faixa')))
  return {
    original: readings,
    cells: { ...cells },
    memory,
    results,
    alerts,
    missing,
    errors: { ...errors },
    blocked,
  }
}
export type BenchCalculation = ReturnType<typeof calculateBench>

export function requireComplete(calculation: BenchCalculation) {
  if (
    calculation.blocked ||
    calculation.missing.length ||
    Object.keys(calculation.errors).length
  )
    throw new AppError(422, 'BENCH_INCOMPLETE')
}
