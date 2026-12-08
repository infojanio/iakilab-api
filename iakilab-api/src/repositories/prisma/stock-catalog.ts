import type { Prisma, PrismaClient } from '@prisma/client'
import type { InventoryCommand } from './Iprisma/inventory-repository.js'

type Selection = Extract<InventoryCommand, { action: 'importCatalog' }>['data']['items']

function comparableName(name: string) {
 return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

export async function listStockCatalog(db: PrismaClient, laboratoryId: string) {
 const [catalog, items] = await Promise.all([
  db.stockCatalogItem.findMany({
   where: { OR: [{ active: true }, { stockItems: { some: { laboratoryId } } }] },
   orderBy: [{ category: 'asc' }, { name: 'asc' }],
  }),
  db.stockItem.findMany({
   where: { laboratoryId },
   select: { id: true, name: true, unit: true, minimum: true, catalogKey: true },
   orderBy: { name: 'asc' },
  }),
 ])
 const linked = new Map(items.filter(item => item.catalogKey).map(item => [item.catalogKey, item.id]))
 const manual = items.filter(item => !item.catalogKey).map(item => ({ item, normalized: comparableName(item.name) }))
 return catalog.map(entry => {
  const normalized = comparableName(entry.name)
  return {
   ...entry,
   localItemId: linked.get(entry.key) ?? null,
   similarItems: manual.filter(({ normalized: name }) =>
    name && (name === normalized || (Math.min(name.length, normalized.length) >= 5 &&
     (name.includes(normalized) || normalized.includes(name)))))
    .map(({ item }) => item),
  }
 })
}

export async function importStockCatalog(tx: Prisma.TransactionClient, laboratoryId: string, items: Selection) {
 const keys = items.map(item => item.catalogKey)
 const [entries, existing] = await Promise.all([
  tx.stockCatalogItem.findMany({ where: { key: { in: keys } }, select: { key: true, active: true } }),
  tx.stockItem.findMany({
   where: { laboratoryId, OR: [{ catalogKey: { in: keys } }, { name: { in: items.map(item => item.name) } }] },
   select: { id: true, name: true, catalogKey: true },
  }),
 ])
 const active = new Map(entries.map(entry => [entry.key, entry.active]))
 const linked = new Map(existing.map(item => [item.catalogKey, item.id]))
 const names = new Map(existing.map(item => [item.name, item.id]))
 const results = []
 for (const item of items) {
  const { catalogKey, name, unit, minimum } = item
  const itemId = linked.get(catalogKey)
  const sameNameId = names.get(name)
  if (itemId) results.push({ catalogKey, status: 'ALREADY_IMPORTED', itemId })
  else if (!active.has(catalogKey)) results.push({ catalogKey, status: 'NOT_FOUND' })
  else if (!active.get(catalogKey)) results.push({ catalogKey, status: 'INACTIVE' })
  else if (unit === 'un' && /\.[0-9]*[1-9]/.test(minimum)) results.push({ catalogKey, status: 'WHOLE_UNITS_REQUIRED' })
  else if (sameNameId) results.push({ catalogKey, status: 'NAME_CONFLICT', itemId: sameNameId })
  else {
   const created = await tx.stockItem.create({ data: { laboratoryId, catalogKey, name, unit, minimum }, select: { id: true } })
   names.set(name, created.id)
   results.push({ catalogKey, status: 'CREATED', itemId: created.id })
  }
 }
 return { results }
}
