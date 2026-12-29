import { technique } from './technical-catalog'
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
  apparentColor: 'SMEWW 2120 E',
  waterTemperature: 'SMEWW 2550 B',
  alkalinity: 'SMEWW 2320 B',
  totalIron: 'SMEWW 3500 Fe B',
  aluminium: 'SMEWW 3500 Al B',
  hardness: 'SMEWW 2340 C',
  carbonDioxide: 'SMEWW 4500 CO₂ B',
  calcium: 'SMEWW 3500 Ca B',
  magnesium: 'SMEWW 3500 Mg B',
  conductivity: 'SMEWW 2510 B',
  manganese: 'SMEWW 3500 Mn B',
  ammoniacal: 'SMEWW 4500-NH₃ D',
  dissolvedOxygen: 'SMEWW 4500 O-C',
}
export function suggestions(key: string, unit?: string) {
  if (key === 'ecoli' && unit === '250 mL')
    return [
      {
        code: 'Filtração por membrana · validar POP para 250 mL',
        source: 'Instituto Adolfo Lutz · água envasada · revisão 03',
        prefill: false,
      },
    ]

  if (key === 'trueColor' && !unit) return []
  const primary = technique(key)
  if (primary && key === 'soilOil' && !unit) return [{...primary,code:'EPA 9071B'}]
  if (primary && key === 'fluoride') return [{...primary,prefill:false}]
  if (primary) return [primary]
  const code = citations[key]
  if (!code) return []
  const source =
    key === 'nitrate'
      ? 'Piloto de piezômetro'
      : key === 'apparentColor'
        ? 'Piloto de água tratada'
        : ['ammoniacal', 'dissolvedOxygen'].includes(key)
          ? 'Modelo de laudo do painel'
          : 'Inventário de água 796/2026'
  const list = [{ code, source: source + ' · conferir edição, técnica e matriz', prefill: true }]
  if (key === 'nitrate')
    list.push({
      code: 'SMEWW 4500 NO₃⁻ D ou 4110 B',
      source: 'Inventário 796/2026 · esclarecer relação entre os códigos',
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
  if (target.key !== f.key || target.volume !== f.volume || target.expression !== f.expression) return false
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
    f?.method || (m.definition.kind === 'SOIL' ? m.definition.reference : 'Sem método analítico explícito'),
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
