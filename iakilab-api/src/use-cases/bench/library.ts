import { templates, type Definition } from './calculation.js'

// The original fixtures remain valid inputs for stored definitions and known cases.
const [direct, , pigments, water, soil, well, micro, effluent, primary, indicators] = templates
if (water.kind !== 'DIRECT' || well.kind !== 'DIRECT' || soil.kind !== 'DIRECT')
  throw Error('Invalid bench template')

const extraWater = [
  ['trueColor', 'Cor verdadeira', 'uH'],
  ['phosphorus', 'Fósforo total', 'mg/L'],
  ['ammoniacal', 'Nitrogênio amoniacal total', 'mg/L N'],
  ['dissolvedOxygen', 'Oxigênio dissolvido', 'mg/L O₂'],
  ['surfactants', 'Surfactantes'],
  ['settledMass', 'Sólidos sedimentáveis (massa)'],
  ['solids', 'Sólidos totais'],
  ['volatile', 'Sólidos voláteis totais'],
  ['fixed', 'Sólidos fixos totais'],
  ['oilGrease', 'Óleos e graxas quantitativos'],
  ['bod', 'DBO₅,₂₀', 'mg/L O₂'],
  ['cod', 'DQO', 'mg/L O₂'],
  ['tss', 'Sólidos suspensos totais'],
  ['settleable', 'Materiais sedimentáveis', 'mL/L'],
].map(([key, label, unit = 'mg/L']) => ({
  key,
  label,
  unit,
  required: false,
  expression: 'LIMIT' as const,
}))
const visual = [
  ['dyes', 'Corantes de origem antrópica'],
  ['floating', 'Materiais flutuantes'],
  ['waste', 'Resíduos sólidos objetáveis'],
  ['taste', 'Substâncias que comuniquem sabor ou odor'],
  ['visualOil', 'Óleos e graxas (visual)'],
].map(([key, label]) => ({ key, label, unit: '', required: false, expression: 'VISUAL' as const }))

export const library: Definition[] = [
  {
    ...well,
    name: 'Registro multiparâmetro de água e efluentes',
    criteria: 'Resultados finais de água. Selecione o serviço e a referência de laudo no pacote.',
    parameters: [
      ...water.parameters.map((field) =>
        field.group === 'BACTERIOLOGICAL'
          ? { ...field, expression: 'PRESENCE' as const, volume: '100 mL', unit: '100 mL' }
          : {
              ...field,
              expression: 'LIMIT' as const,
              required: field.key !== 'freeChlorine' && field.required,
            },
      ),
      ...extraWater,
      ...visual,
    ],
  },
  { ...micro, name: 'Ficha de microbiologia de água' },
  pigments,
  { ...effluent, name: 'Ficha de resultados finais de efluentes' },
  { ...direct, criteria: 'Ensaios avulsos com leitura numérica e unidade.' },
  {
    ...soil,
    templateId: 'soilComplete',
    reference: 'Manual de Métodos de Análise de Solo — Embrapa, 3ª ed., 2017',
    name: 'Análise de solo — registro completo de resultados',
    parameters: [
      ...soil.parameters,
      { key: 'soil-7', label: 'CTC a pH 7 (T)', unit: 'cmolc/dm³', required: false },
    ].sort((a, b) => Number(a.key.slice(5)) - Number(b.key.slice(5))),
  },
  { ...primary, name: 'Fertilidade do solo — resultados primários' },
  {
    ...indicators,
    name: 'Fertilidade do solo — cálculo de indicadores',
    criteria:
      'Confira Na, conversão de K e Na em massa e precisão. Desative a conversão para aceitar apenas unidades de carga.',
  },
  {
    ...soil,
    templateId: 'environment',
    name: 'Solo ambiental — registro de resultados finais',
    reference: 'Confirmar procedimento por parâmetro',
    criteria: 'Conferir fração, base e unidade antes da aprovação.',
    parameters: [
      ['soilPh', 'pH', ''],
      ['soilSurf', 'Surfactantes'],
      ['soilOil', 'Óleos e graxas totais'],
      ['mineralOil', 'Óleos minerais'],
      ['plantOil', 'Óleos vegetais e gorduras animais'],
      ['benzene', 'Benzeno', 'µg/kg'],
      ['ethylbenzene', 'Etilbenzeno', 'µg/kg'],
      ['toluene', 'Tolueno', 'µg/kg'],
      ['xylene', 'Xileno total', 'µg/kg'],
    ].map(([key, label, unit = 'mg/kg']) => ({
      key,
      label,
      unit,
      required: true,
      expression: 'LIMIT' as const,
    })),
  },
]
