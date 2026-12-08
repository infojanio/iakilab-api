import { PrismaClient } from '@prisma/client'
import type { inventoryUnits } from '../src/use-cases/inventory/input.js'

type Unit = typeof inventoryUnits[number]
const groups: { category: string; entries: [string, string, Unit][] }[] = [
 { category: 'Frascos e coleta', entries: [
  ['frasco-pe-250ml', 'Frasco de polietileno 250 mL', 'un'],
  ['frasco-pe-500ml', 'Frasco de polietileno 500 mL', 'un'],
  ['frasco-pe-1l', 'Frasco de polietileno 1 L', 'un'],
  ['frasco-ambar-250ml', 'Frasco de vidro âmbar 250 mL', 'un'],
  ['frasco-ambar-500ml', 'Frasco de vidro âmbar 500 mL', 'un'],
  ['frasco-esteril-100ml', 'Frasco estéril 100 mL', 'un'],
  ['saco-solo', 'Saco para amostra de solo', 'un'],
  ['tampa', 'Tampa', 'un'],
  ['lacre', 'Lacre', 'un'],
  ['etiqueta', 'Etiqueta de identificação', 'un'],
 ] },
 { category: 'Consumíveis de bancada', entries: [
  ['papel-filtro', 'Papel-filtro', 'un'],
  ['membrana-filtrante', 'Membrana filtrante', 'un'],
  ['ponteira-pipeta', 'Ponteiras de pipeta', 'un'],
  ['tubo-descartavel', 'Tubos descartáveis', 'un'],
  ['cubeta-descartavel', 'Cubetas descartáveis', 'un'],
  ['luvas', 'Luvas', 'un'],
 ] },
 { category: 'Padrões e controles', entries: [
  ['tampao-ph4', 'Tampão pH 4,00', 'mL'],
  ['tampao-ph7', 'Tampão pH 7,00', 'mL'],
  ['tampao-ph10', 'Tampão pH 10,00', 'mL'],
  ['padrao-turbidez', 'Padrão de turbidez', 'mL'],
  ['padrao-condutividade', 'Padrão de condutividade', 'mL'],
  ['padrao-potassio', 'Solução padrão de potássio', 'mL'],
  ['padrao-sodio', 'Solução padrão de sódio', 'mL'],
  ['padrao-calcio', 'Solução padrão de cálcio', 'mL'],
  ['padrao-magnesio', 'Solução padrão de magnésio', 'mL'],
  ['padrao-fosforo', 'Solução padrão de fósforo', 'mL'],
 ] },
 { category: 'Reagentes e soluções', entries: [
  ['dpd-cloro-livre', 'Reagente DPD para cloro livre', 'un'],
  ['dpd-cloro-total', 'Reagente DPD para cloro total', 'un'],
  ['edta', 'Solução de EDTA', 'mL'],
  ['tiossulfato-sodio', 'Tiossulfato de sódio', 'g'],
  ['acetato-amonio', 'Acetato de amônio', 'g'],
  ['cloreto-potassio', 'Cloreto de potássio', 'g'],
  ['agua-deionizada', 'Água deionizada', 'L'],
 ] },
]

const prisma = new PrismaClient()
try {
 const { count } = await prisma.stockCatalogItem.createMany({
  data: groups.flatMap(({ category, entries }) => entries.map(([key, name, suggestedUnit]) =>
   ({ key, name, category, suggestedUnit, active: true }))),
  skipDuplicates: true,
 })
 console.log(`Catálogo de estoque: ${count} novos itens.`)
} finally {
 await prisma.$disconnect()
}
