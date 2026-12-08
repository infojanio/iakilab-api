import type { StockItem } from '../services/inventory'

type StockReference = { key: string; name: string }

const bottles: StockReference[] = [
 { key: 'frasco-pe-250ml', name: 'Frasco de polietileno 250 mL' },
 { key: 'frasco-pe-500ml', name: 'Frasco de polietileno 500 mL' },
 { key: 'frasco-pe-1l', name: 'Frasco de polietileno 1 L' },
 { key: 'frasco-ambar-250ml', name: 'Frasco de vidro âmbar 250 mL' },
 { key: 'frasco-ambar-500ml', name: 'Frasco de vidro âmbar 500 mL' },
 { key: 'frasco-esteril-100ml', name: 'Frasco estéril 100 mL' },
]
const label = { key: 'etiqueta', name: 'Etiqueta de identificação' }

export const preparationSuggestions = {
 identification: { label: 'Montagem e identificação', materials: [label] },
 sealing: { label: 'Montagem com tampa e lacre', materials: [
  { key: 'tampa', name: 'Tampa' }, { key: 'lacre', name: 'Lacre' }, label,
 ] },
 rinsing: { label: 'Enxágue com água deionizada', materials: [
  { key: 'agua-deionizada', name: 'Água deionizada' }, label,
 ] },
}
export type PreparationSuggestion = keyof typeof preparationSuggestions
export type BottleOption = StockReference & { item?: StockItem; fromStock?: boolean }

export function comparableBottleName(value: string) {
 return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

function matchStock(items: StockItem[], reference: StockReference) {
 const imported = items.find(item => item.catalogKey === reference.key)
 if (imported) return imported
 const name = comparableBottleName(reference.name)
 const local = items.filter(item => !item.catalogKey && comparableBottleName(item.name) === name)
 return local.length === 1 ? local[0] : undefined
}

export function bottleOptions(items: StockItem[]): BottleOption[] {
 const standard = bottles.map(reference => ({ ...reference, item: matchStock(items, reference) }))
 const listed = new Set(standard.map(bottle => bottle.item?.id))
 return [...standard, ...items.filter(item => !listed.has(item.id) && /^\s*frascos?\b/i.test(item.name))
  .map(item => ({ key: item.id, name: item.name, item, fromStock: true }))]
}

export function suggestedMaterials(items: StockItem[], bottle: BottleOption | undefined, suggestion: PreparationSuggestion) {
 const materials = preparationSuggestions[suggestion].materials.map(reference =>
  ({ name: reference.name, item: matchStock(items, reference) }))
 return bottle ? [{ name: bottle.name, item: bottle.item }, ...materials] : materials
}
