// Sample.type is free text. Keep distinct water subtypes even when they share a report template.
const catalog = new Map([
  ['agua', ['WATER', 'Água']],
  ['agua tratada', ['TREATED_WATER', 'Água tratada']],
  ['agua bruta', ['RAW_WATER', 'Água bruta']],
  ['agua superficial', ['SURFACE_WATER', 'Água superficial']],
  ['agua subterranea', ['GROUNDWATER', 'Água subterrânea']],
  ['agua potavel', ['DRINKING_WATER', 'Água potável']],
  ['efluente', ['EFFLUENT', 'Efluente']],
  ['solo', ['SOIL', 'Solo']],
  ['', ['UNCLASSIFIED', 'Sem classificação']],
  ['sem classificacao', ['UNCLASSIFIED', 'Sem classificação']],
])

export function sampleMatrices(rows: { name: string; count: number }[]) {
  const groups = new Map<string, { id: string; name: string; count: number }>()
  for (const row of rows) {
    const label = row.name.trim().replace(/\s+/g, ' ').normalize('NFC')
    const key = label.toLowerCase()
    const [id, name] = catalog.get(key.normalize('NFD').replace(/\p{Diacritic}/gu, '')) ?? ['custom:' + key, label]
    const group = groups.get(id) ?? { id, name, count: 0 }
    group.count += row.count
    groups.set(id, group)
  }
  return [...groups.values()].sort((a,b) => b.count - a.count || a.name.localeCompare(b.name, 'pt-BR'))
}
