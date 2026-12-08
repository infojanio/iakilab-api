import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { expect, it, vi } from 'vitest'
import type { Actor } from '../src/domain.js'
import { PrismaInventoryRepository } from '../src/repositories/prisma/prisma-inventory-repository.js'
import { PrismaCollectionPreparationRepository } from '../src/repositories/prisma/prisma-collection-preparation-repository.js'
import type { InventoryCommand, InventoryDraft } from '../src/repositories/prisma/Iprisma/inventory-repository.js'
import { AuthService } from '../src/use-cases/auth/auth-service.js'
import { ManageInventoryUseCase } from '../src/use-cases/inventory/manage-inventory.js'
import { catalogImportInput, draftInput, movementInput } from '../src/use-cases/inventory/input.js'
import { MemoryAuth } from './memory-auth.js'

const date = (offset = 0) => {
 const local = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())
 return new Date(Date.parse(local) + offset * 86400000).toISOString().slice(0, 10)
}
const actor = { id: randomUUID(), name: 'Equipe LabMoura' }

it('aplica ativação, permissões de gravação e valida os dados de consumo', async () => {
 const lab = randomUUID()
 const other = randomUUID()
 const repository = { execute: vi.fn() }
 const authRepository = new MemoryAuth()
 const stockByLaboratory = new Map<string, boolean>()
 vi.spyOn(authRepository, 'laboratory').mockImplementation(async id => ({
  id, slug: id, name: id, active: true, stockEnabled: stockByLaboratory.get(id),
 }))
 const service = new ManageInventoryUseCase(new AuthService(authRepository), repository, lab)
 const user: Actor = {
  user: { ...actor, active: true, globalRole: 'USER', email: 'pilot@example.test', passwordHash: '' },
  role: 'ANALISTA', laboratoryId: lab, sessionId: randomUUID(),
 }
 const adjustment = { action: 'movement', data: { lotId: randomUUID(), kind: 'ADJUSTMENT', quantity: '1', reason: 'Inventário' } } as const
 await expect(service.execute({ actor: user, laboratoryId: other }, { action: 'overview' })).rejects.toMatchObject({ status: 403 })
 await expect(service.execute({ actor: { ...user, laboratoryId: other } }, { action: 'overview' })).rejects.toMatchObject({ status: 404 })
 await expect(service.execute({ actor: user }, adjustment)).rejects.toMatchObject({ status: 403 })
 const selection = { catalogKey: 'test-item', name: 'Frasco', minimum: '0', unit: 'un' } as const
 const importCommand = { action: 'importCatalog', data: catalogImportInput.parse({ items: [selection] }) } as const
 expect(catalogImportInput.safeParse({ items: [selection, selection] }).success).toBe(false)
 await expect(service.execute({ actor: { ...user, role: 'SUPER_ADMIN' } }, importCommand))
  .rejects.toMatchObject({ status: 403 })
 await expect(service.execute({ actor: user, laboratoryId: other }, importCommand)).rejects.toMatchObject({ status: 403 })
 expect(repository.execute).not.toHaveBeenCalled()
 await service.execute({ actor: user }, importCommand)
 expect(repository.execute).toHaveBeenCalledWith(lab, actor, importCommand)
 await service.execute({ actor: { ...user, role: 'ADMIN' } }, adjustment)
 expect(repository.execute).toHaveBeenCalledWith(lab, actor, adjustment)
 stockByLaboratory.set(other, true)
 await service.execute({ actor: { ...user, laboratoryId: other } }, { action: 'overview' })
 expect(repository.execute).toHaveBeenCalledWith(other, actor, { action: 'overview' })
 stockByLaboratory.set(lab, false)
 await expect(service.execute({ actor: user }, { action: 'availability' })).resolves.toEqual({ enabled: false })
 await expect(service.execute({ actor: user }, { action: 'overview' })).rejects.toMatchObject({ status: 404 })
 expect(movementInput.safeParse({ ...adjustment.data, reason: '' }).success).toBe(false)
 expect(movementInput.safeParse({ ...adjustment.data, kind: 'LOSS' }).success).toBe(false)
 expect(draftInput.safeParse({ inputs: [{ lotId: adjustment.data.lotId, quantity: '0' }] }).success).toBe(false)
})

it.runIf(process.env.RUN_POSTGRES_TESTS === 'true')('movimenta lotes, calcula alertas e custos e protege preparos concorrentes', async () => {
 const url = new URL(process.env.DATABASE_URL ?? '')
 if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.pathname !== '/iakilab_test')
  throw new Error('Use PostgreSQL local exclusivo iakilab_test.')
 const db = new PrismaClient()
 const [lab, other] = [randomUUID(), randomUUID()]
 const repository = new PrismaInventoryRepository(db)
 const execute = (command: InventoryCommand, tenant = lab) => repository.execute(tenant, actor, command)
 const balance = async (id: string) => (await db.stockLot.findUniqueOrThrow({
  where: { laboratoryId_id: { laboratoryId: lab, id } },
 })).balance.toFixed()
 const item = async (name: string, minimum: string, unit: 'un' | 'mL' = 'un') => {
  await execute({ action: 'item', data: { name, minimum, unit } })
  return (await db.stockItem.findUniqueOrThrow({ where: { laboratoryId_name: { laboratoryId: lab, name } } })).id
 }
 const entry = async (itemId: string, code: string, quantity: string, expiresOn?: string, unitCost?: string) => {
  await execute({ action: 'entry', data: { itemId, code, quantity, receivedOn: date(-10), expiresOn, unitCost } })
  return (await db.stockLot.findUniqueOrThrow({
   where: { laboratoryId_itemId_code: { laboratoryId: lab, itemId, code } },
  })).id
 }
 const draft = (id: string, code: string, inputs: InventoryDraft['inputs'], quantity = 24) => ({
  action: 'draft' as const, id, data: {
   expected: null, code, bottleType: 'Vidro', quantity, preparedAt: new Date().toISOString(), responsible: actor.name, inputs,
  },
 })
 const finalize = (id: string) => execute({ action: 'finalize', id, revision: 1 })
 const prep = (id: string) => db.bottlePrepLot.findUniqueOrThrow({ where: { laboratoryId_id: { laboratoryId: lab, id } } })
 try {
  await db.laboratory.createMany({ data: [lab, other].map(id => ({ id, slug: id, name: id })) })
  const bottles = await item('Frasco de vidro', '10')
  const lot = await entry(bottles, 'A', '28', date(15), '0.6')
  const expired = await entry(bottles, 'Vencido', '5', date(-1))
  const main = randomUUID()
  const create = draft(main, 'PREP-25', [{ lotId: lot, quantity: '10' }, { lotId: lot, quantity: '15' }])
  await execute(create)
  await execute(create)
  expect(await balance(lot)).toBe('28')
  expect(await prep(main)).toMatchObject({ stage: 'DRAFT', available: false, revision: 1 })
  await finalize(main)
  await finalize(main)
  expect(await balance(lot)).toBe('3')
  const saved = await prep(main)
  expect(saved).toMatchObject({ stage: 'FINALIZED', available: true, quantity: 24, record: {
   cost: { known: '15', total: '15', perBottle: '0.625' },
  } })
  expect(await execute({ action: 'overview' })).toMatchObject({ warningDays: 30, items: [{
   status: 'LOW', usable: expect.anything(),
   lots: expect.arrayContaining([expect.objectContaining({ id: expired, status: 'EXPIRED' }),
    expect.objectContaining({ id: lot, status: 'EXPIRING' })]),
  }] })
  const overview = await execute({ action: 'overview' }) as { items: { usable: { toFixed(): string } }[] }
  expect(overview.items[0]?.usable.toFixed()).toBe('3')
  await execute({ action: 'settings', warningDays: 7 })
  expect(await execute({ action: 'overview' })).toMatchObject({ items: [{ lots: expect.arrayContaining([
   expect.objectContaining({ id: lot, status: 'AVAILABLE' }),
  ]) }] })

  const wrong = randomUUID()
  await execute(draft(wrong, 'VENCIDO', [{ lotId: lot, quantity: '1' }, { lotId: expired, quantity: '1' }]))
  await expect(finalize(wrong)).rejects.toMatchObject({ code: 'STOCK_LOT_EXPIRED' })
  expect(await balance(lot)).toBe('3')
  expect(await balance(expired)).toBe('5')
  expect(await prep(wrong)).toMatchObject({ stage: 'DRAFT' })
  await expect(execute(draft(randomUUID(), 'ALHEIO', [{ lotId: lot, quantity: '1' }]), other))
   .rejects.toMatchObject({ code: 'STOCK_LOT_NOT_FOUND' })
  await expect(execute({ action: 'finalize', id: main, revision: 1 }, other)).rejects.toMatchObject({ status: 404 })

  const insufficient = randomUUID()
  await execute(draft(insufficient, 'REPETIDO', [{ lotId: lot, quantity: '2' }, { lotId: lot, quantity: '2' }]))
  await expect(finalize(insufficient)).rejects.toMatchObject({ code: 'STOCK_INSUFFICIENT' })
  const [first, second] = [randomUUID(), randomUUID()]
  await execute(draft(first, 'CONCORRENTE-1', [{ lotId: lot, quantity: '2' }]))
  await execute(draft(second, 'CONCORRENTE-2', [{ lotId: lot, quantity: '2' }]))
  const concurrent = await Promise.allSettled([finalize(first), finalize(second)])
  expect(concurrent.filter(result => result.status === 'fulfilled')).toHaveLength(1)
  expect(concurrent.find(result => result.status === 'rejected')).toMatchObject({ reason: { code: 'STOCK_INSUFFICIENT' } })
  expect(await balance(lot)).toBe('1')

  await execute({ action: 'reverse', id: main, reason: 'Correção técnica' })
  await execute({ action: 'reverse', id: main, reason: 'Repetição' })
  expect(await balance(lot)).toBe('26')
  expect(await prep(main)).toMatchObject({ stage: 'REVERSED', available: false, record: {
   reversal: { reason: 'Correção técnica', actor }, cost: { total: '15' },
  } })
  const audited = await db.stockMovement.findMany({ where: { laboratoryId: lab, preparationId: main }, orderBy: { recordedAt: 'asc' } })
  expect(audited.map(row => [row.kind, row.quantity.toFixed(), row.unitCost?.toFixed(), row.actorId, row.reason]))
   .toEqual([['CONSUMPTION', '-25', '0.6', actor.id, null], ['REVERSAL', '25', '0.6', actor.id, 'Correção técnica']])

  const liquid = await item('Insumo líquido', '0.5', 'mL')
  const withoutCost = await entry(liquid, 'LÍQUIDO', '2.5')
  const costPending = randomUUID()
  await execute(draft(costPending, 'SEM-CUSTO', [{ lotId: withoutCost, quantity: '1.25' }, { lotId: lot, quantity: '1' }]))
  await finalize(costPending)
  expect(await prep(costPending)).toMatchObject({ record: { cost: { known: '0.6', total: null, perBottle: null } } })
  expect(await balance(withoutCost)).toBe('1.25')
  const route = await db.collectionRoute.create({ data: {
   laboratoryId: lab, collector: 'Equipe', plannedDate: new Date(date()),
   preparation: { assignments: [{ lotId: costPending }] },
  } })
  await expect(execute({ action: 'reverse', id: costPending.toUpperCase(), reason: 'Vinculado' }))
   .rejects.toMatchObject({ code: 'STOCK_PREPARATION_IN_USE' })
  await db.collectionRoute.delete({ where: { id: route.id } })
  await db.bottlePrepLot.update({ where: { laboratoryId_id: { laboratoryId: lab, id: costPending } }, data: { used: 1 } })
  await expect(execute({ action: 'reverse', id: costPending, reason: 'Em uso' }))
   .rejects.toMatchObject({ code: 'STOCK_PREPARATION_IN_USE' })

  await execute({ action: 'movement', data: { lotId: withoutCost, kind: 'LOSS', quantity: '-0.25', reason: 'Quebra' } })
  await execute({ action: 'movement', data: { lotId: withoutCost, kind: 'ADJUSTMENT', quantity: '-1', reason: 'Contagem' } })
  expect(await balance(withoutCost)).toBe('0')
  expect(await execute({ action: 'movements', filters: { itemId: liquid, from: date(), to: date(), kind: 'LOSS', page: 1 } }))
   .toMatchObject({ rows: [{ kind: 'LOSS', reason: 'Quebra', actorId: actor.id }] })

  const legacy = await new PrismaCollectionPreparationRepository(db).saveLot(lab, undefined, {
   code: 'HISTÓRICO', bottleType: 'Vidro', quantity: 1, preparedAt: new Date().toISOString(),
   available: true, responsible: actor.name, inputs: [{ name: 'Frasco de vidro', lot: 'A' }],
  }, actor)
  expect(legacy).toMatchObject({ stage: 'LEGACY', record: { inputs: [{ name: 'Frasco de vidro', lot: 'A' }] } })
  expect(await balance(lot)).toBe('25')
 } finally {
  const laboratoryId = { in: [lab, other] }
  await db.stockMovement.deleteMany({ where: { laboratoryId } })
  await db.stockLot.deleteMany({ where: { laboratoryId } })
  await db.stockItem.deleteMany({ where: { laboratoryId } })
  await db.stockSettings.deleteMany({ where: { laboratoryId } })
  await db.collectionRoute.deleteMany({ where: { laboratoryId } })
  await db.bottlePrepLot.deleteMany({ where: { laboratoryId } })
  await db.laboratory.deleteMany({ where: { id: laboratoryId } })
  await db.$disconnect()
 }
}, 15000)

it.runIf(process.env.RUN_POSTGRES_TESTS === 'true')('importa catálogo sem duplicar e usa o lote importado no preparo', async () => {
 const url = new URL(process.env.DATABASE_URL ?? '')
 if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.pathname !== '/iakilab_test')
  throw new Error('Use PostgreSQL local exclusivo iakilab_test.')
 const db = new PrismaClient()
 const labs = [randomUUID(), randomUUID()]
 const [lab, other] = labs
 const repository = new PrismaInventoryRepository(db)
 const execute = (command: InventoryCommand, tenant = lab) => repository.execute(tenant, actor, command)
 const prefix = 'test-' + randomUUID()
 const bottle = { catalogKey: prefix + '-frasco', name: 'Frasco de polietileno 500 mL', unit: 'un', minimum: '4' } as const
 const buffer = { catalogKey: prefix + '-tampao', name: 'Tampão pH 7,00', unit: 'mL', minimum: '2.5' } as const
 const dpd = { catalogKey: prefix + '-dpd', name: 'Reagente DPD para cloro livre', unit: 'un', minimum: '0' } as const
 const batch = [bottle, buffer, dpd]
 const importItems = (items: Array<{ catalogKey: string; name: string; minimum: string; unit: 'un' | 'mL' }>, tenant = lab) =>
  execute({ action: 'importCatalog', data: catalogImportInput.parse({ items }) }, tenant)
 try {
  await db.laboratory.createMany({ data: labs.map(id => ({ id, slug: id, name: id })) })
  await db.stockCatalogItem.createMany({ data: batch.map(item => ({
   key: item.catalogKey, name: item.name, suggestedUnit: item.unit, category: 'Teste',
  })) })
  await execute({ action: 'item', data: { name: 'frasco de polietileno 500ml', unit: 'un', minimum: '0' } })
  expect(await execute({ action: 'catalog' })).toEqual(expect.arrayContaining([
   expect.objectContaining({ key: bottle.catalogKey, localItemId: null,
    similarItems: [expect.objectContaining({ name: 'frasco de polietileno 500ml' })] }),
  ]))
  await execute({ action: 'item', data: { name: dpd.name, minimum: '1', unit: 'un' } })
  await expect(importItems([dpd])).resolves.toMatchObject({ results: [{ status: 'NAME_CONFLICT' }] })
  const selection = batch.map(item => item === dpd ? { ...item, name: dpd.name + ' (sachê)' } : item)
  const concurrent = await Promise.all([importItems(selection), importItems(selection)]) as { results: { status: string }[] }[]
  expect(concurrent.map(result => result.results.map(row => row.status).join(',')).sort())
   .toEqual(['ALREADY_IMPORTED,ALREADY_IMPORTED,ALREADY_IMPORTED', 'CREATED,CREATED,CREATED'])
  await expect(importItems(selection)).resolves.toMatchObject({
   results: batch.map(() => ({ status: 'ALREADY_IMPORTED' })),
  })
  const overview = await execute({ action: 'overview' }) as { items: { catalogKey: string | null; usable: { toFixed(): string }; lots: unknown[] }[] }
  expect(overview.items.filter(row => row.catalogKey).map(row => [row.usable.toFixed(), row.lots])).toEqual([
   ['0', []], ['0', []], ['0', []],
  ])
  await expect(importItems([bottle], other)).resolves.toMatchObject({ results: [{ status: 'CREATED' }] })
  const local = await db.stockItem.findUniqueOrThrow({
   where: { laboratoryId_catalogKey: { laboratoryId: lab, catalogKey: bottle.catalogKey } },
  })
  expect(await db.stockItem.count({ where: { catalogKey: bottle.catalogKey } })).toBe(2)
  await db.stockCatalogItem.update({ where: { key: buffer.catalogKey }, data: { active: false, name: 'Nome atualizado' } })
  await expect(importItems([buffer], other)).resolves.toMatchObject({ results: [{ status: 'INACTIVE' }] })
  expect(await execute({ action: 'catalog' }, other)).not.toEqual(expect.arrayContaining([expect.objectContaining({ key: buffer.catalogKey })]))
  await expect(importItems([buffer])).resolves.toMatchObject({ results: [{ status: 'ALREADY_IMPORTED' }] })
  expect(await db.stockItem.findFirst({ where: { laboratoryId: lab, catalogKey: buffer.catalogKey } }))
   .toMatchObject({ name: buffer.name })

  const lot = await execute({ action: 'entry', data: {
   itemId: local.id, code: 'IMPORTADO', quantity: '10', receivedOn: date(), supplier: 'Fornecedor de teste',
  } }) as { id: string; supplier: string }
  expect(lot.supplier).toBe('Fornecedor de teste')
  const preparation = randomUUID()
  await execute({ action: 'draft', id: preparation, data: {
   expected: null, code: 'PREP-IMPORTADO', bottleType: 'Polietileno', quantity: 2,
   preparedAt: new Date().toISOString(), responsible: actor.name, inputs: [{ lotId: lot.id, quantity: '2' }],
  } })
  await execute({ action: 'finalize', id: preparation, revision: 1 })
  const consumed = await db.stockLot.findUniqueOrThrow({ where: { id: lot.id } })
  expect(consumed.balance.toFixed()).toBe('8')
 } finally {
  const laboratoryId = { in: labs }
  await db.stockMovement.deleteMany({ where: { laboratoryId } })
  await db.stockLot.deleteMany({ where: { laboratoryId } })
  await db.bottlePrepLot.deleteMany({ where: { laboratoryId } })
  await db.stockItem.deleteMany({ where: { laboratoryId } })
  await db.stockCatalogItem.deleteMany({ where: { key: { in: batch.map(row => row.catalogKey) } } })
  await db.laboratory.deleteMany({ where: { id: laboratoryId } })
  await db.$disconnect()
 }
}, 15000)
