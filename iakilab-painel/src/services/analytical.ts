import type { BenchField, Method } from './bench'

export function searchTerm(text: string) {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/smeww/g, 'smww')
    .replace(/[^a-z0-9]/g, '')
}
const citations: Record<string, string> = {
  nitrate: 'SMEWW 4500 NO₃⁻ D',
  ecoli: 'SMEWW 9221 F',
  apparentColor: 'SMEWW 2120 E',
  soilOil: 'EPA 9071B',
  fluoride: 'SMEWW 4500 F⁻ C ou 4110 B',
  turbidity: 'SMEWW 2130 B',
  ph: 'SMEWW 4500 B',
  waterTemperature: 'SMEWW 2550 B',
  alkalinity: 'SMEWW 2320 B',
  totalIron: 'SMEWW 3500 Fe B',
  aluminium: 'SMEWW 3500 Al B',
  hardness: 'SMEWW 2340 C',
  oxygenConsumed: 'SMEWW 4500-O B',
  chloride: 'SMEWW 4500 Cl⁻ B ou 4110 B',
  carbonDioxide: 'SMEWW 4500 CO₂ B',
  tds: 'SMEWW 2510 B',
  nitrite: 'USEPA 8507 ou SMEWW 4110 B',
  calcium: 'SMEWW 3500 Ca B',
  magnesium: 'SMEWW 3500 Mg B',
  conductivity: 'SMEWW 2510 B',
  manganese: 'SMEWW 3500 Mn B',
  sulfate: 'USEPA 8051 ou SMEWW 4110 B',
  totalColiforms: 'SMEWW 9222 B',
  thermotolerantColiforms: 'SMEWW 9221 F',
  phosphorus: 'SMEWW 4500-P B',
  ammoniacal: 'SMEWW 4500-NH₃ D',
  dissolvedOxygen: 'SMEWW 4500 O-C',
}
export function suggestions(key: string) {
  const code = citations[key]
  const source =
    key === 'soilOil'
      ? 'Piloto de solo ambiental · EPA, conferir fração e base'
      : ['ecoli', 'nitrate'].includes(key)
        ? 'Piloto de piezômetro · conferir edição e expressão'
        : key === 'apparentColor'
          ? 'Piloto de água tratada · conferir edição'
          : ['phosphorus', 'ammoniacal', 'dissolvedOxygen'].includes(key)
            ? 'Modelo de laudo do painel · conferir aplicação'
            : 'Inventário de água 796/2026 · conferir transcrição e aplicação'
  const list = code
    ? [
        {
          code,
          source,
          prefill:
            !code.includes(' ou ') &&
            !['ph', 'tds', 'oxygenConsumed', 'thermotolerantColiforms'].includes(key),
        },
      ]
    : []
  if(key==='ph') list.push({code:'SMWW 4500-H⁺ B', source:'Standard Methods · eletrometria · conferir técnica e edição',prefill:false})
  if (key === 'nitrate')
    list.push({
      code: 'SMEWW 4500 NO₃⁻ D ou 4110 B',
      source: 'Inventário 796/2026 · esclarecer relação entre os códigos',
      prefill: false,
    })
  if (key === 'turbidity')
    list.push({
      code: 'EPA 180.1',
      source: 'Catálogo EPA · confirmar aplicabilidade local',
      prefill: true,
    })
  if (key.startsWith('soil-'))
    list.push({
      code: 'Manual de Métodos de Análise de Solo, Embrapa, 2017',
      source: 'Piloto agronômico · confirmar capítulo e procedimento',
      prefill: false,
    })
  return list
}
export function form(f: BenchField) {
  return [
    f.unit || 'Adimensional',
    {
      LIMIT: 'Número ou limite',
      PRESENCE: 'Presença/ausência',
      NUMERIC: 'Numérico',
      VISUAL: 'Visual',
      NMP: 'NMP',
      UFC: 'UFC',
    }[f.expression ?? 'NUMERIC'],
  ].join(' · ')
}
export function compatibleProcedure(target: BenchField, f: BenchField) {
  if (target.key !== f.key || target.volume !== f.volume || target.expression !== f.expression)
    return false
  if (target.key === 'nitrate') {
    const nitrogen = (unit: string) =>
      /^mg\/l(?:como)?(?:n|n-no3)$/i.test(unit.normalize('NFKC').replace(/\s/g, ''))
    return nitrogen(target.unit) && nitrogen(f.unit)
  }
  return target.unit === f.unit
}
export function analyticalLabel(m: Method, key: string) {
  const f = (m.serviceFields ?? m.fields).find((f) => f.key === key)
  return [
    f?.method ||
      (m.definition.kind === 'SOIL' ? m.definition.reference : 'Sem método analítico explícito'),
    m.definition.name,
    'v' + m.version,
    f && form(f),
  ]
    .filter(Boolean)
    .join(' · ')
}
export function matchesProcedure(key: string, label: string, code: string, query: string) {
  const aliases: Record<string, string> = {
    nitrate: 'NO3 nitrato nitrogênio',
    ecoli: 'E. coli Escherichia coli',
    ph: 'potencial hidrogeniônico',
  }
  return searchTerm([key, label, code, aliases[key]].join(' ')).includes(searchTerm(query))
}
