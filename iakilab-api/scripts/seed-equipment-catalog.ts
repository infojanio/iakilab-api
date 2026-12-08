import { PrismaClient } from '@prisma/client'

type Entry = [key: string, name: string, type: string, usage: 'FIELD' | 'LABORATORY' | 'BOTH', parameters?: string[]]

const groups: { category: string; entries: Entry[] }[] = [
 { category: 'Instrumentos de medição', entries: [
  ['phmetro-portatil', 'pHmetro portátil', 'pHmetro', 'FIELD', ['pH', 'Temperatura']],
  ['phmetro-bancada', 'pHmetro de bancada', 'pHmetro', 'LABORATORY', ['pH', 'Temperatura']],
  ['turbidimetro-portatil', 'Turbidímetro portátil', 'Turbidímetro', 'FIELD', ['Turbidez']],
  ['turbidimetro-bancada', 'Turbidímetro de bancada', 'Turbidímetro', 'LABORATORY', ['Turbidez']],
  ['condutivimetro', 'Condutivímetro', 'Condutivímetro', 'BOTH', ['Condutividade elétrica']],
  ['oximetro', 'Oxímetro', 'Oxímetro', 'FIELD', ['Oxigênio dissolvido']],
  ['termometro', 'Termômetro', 'Termômetro', 'BOTH', ['Temperatura']],
  ['multiparametro', 'Medidor multiparâmetro', 'Medidor multiparâmetro', 'FIELD',
   ['pH', 'Temperatura', 'Condutividade elétrica', 'Oxigênio dissolvido']],
 ] },
 { category: 'Equipamentos analíticos', entries: [
  ['colorimetro-cloro', 'Colorímetro para cloro', 'Colorímetro', 'BOTH', ['Cloro residual livre', 'Cloro residual total']],
  ['fluorimetro', 'Fluorímetro para fluoreto', 'Fluorímetro', 'BOTH', ['Fluoreto']],
  ['espectrofotometro', 'Espectrofotômetro', 'Espectrofotômetro', 'LABORATORY', ['Cor aparente', 'Fósforo']],
  ['fotometro-chama', 'Fotômetro de chama', 'Fotômetro de chama', 'LABORATORY', ['Potássio', 'Sódio']],
 ] },
 { category: 'Equipamentos de pesagem', entries: [
  ['balanca-analitica', 'Balança analítica', 'Balança analítica', 'LABORATORY', ['Massa']],
  ['balanca-precisao', 'Balança de precisão', 'Balança de precisão', 'LABORATORY', ['Massa']],
 ] },
 { category: 'Equipamentos volumétricos', entries: [
  ['micropipeta', 'Micropipeta', 'Micropipeta', 'LABORATORY'],
  ['bureta', 'Bureta', 'Bureta', 'LABORATORY'],
 ] },
 { category: 'Equipamentos de preparação', entries: [
  ['agitador-magnetico', 'Agitador magnético', 'Agitador magnético', 'LABORATORY'],
  ['agitador-orbital', 'Agitador orbital', 'Agitador orbital', 'LABORATORY'],
  ['centrifuga', 'Centrífuga', 'Centrífuga', 'LABORATORY'],
  ['filtracao-vacuo', 'Sistema de filtração a vácuo', 'Sistema de filtração a vácuo', 'LABORATORY'],
  ['destilador', 'Destilador', 'Destilador', 'LABORATORY'],
  ['deionizador', 'Deionizador', 'Deionizador', 'LABORATORY'],
 ] },
 { category: 'Equipamentos térmicos', entries: [
  ['banho-maria', 'Banho-maria', 'Banho-maria', 'LABORATORY'],
  ['estufa', 'Estufa', 'Estufa', 'LABORATORY', ['Temperatura']],
  ['mufla', 'Mufla', 'Mufla', 'LABORATORY'],
  ['incubadora', 'Incubadora', 'Incubadora', 'LABORATORY'],
  ['autoclave', 'Autoclave', 'Autoclave', 'LABORATORY'],
 ] },
 { category: 'Equipamentos de conservação', entries: [
  ['refrigerador', 'Refrigerador', 'Refrigerador', 'LABORATORY', ['Temperatura']],
  ['freezer', 'Freezer', 'Freezer', 'LABORATORY', ['Temperatura']],
 ] },
]

const db = new PrismaClient()
try {
 const { count } = await db.equipmentCatalogItem.createMany({
  data: groups.flatMap(({ category, entries }) =>
   entries.map(([key, name, type, usage, suggestedParameters]) => ({ key, name, type, category, usage, suggestedParameters }))),
  skipDuplicates: true,
 })
 console.log(`Catálogo de equipamentos: ${count} novos tipos.`)
} finally {
 await db.$disconnect()
}
