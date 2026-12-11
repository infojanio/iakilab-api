import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { PrismaServiceOrderRepository } from '../src/repositories/prisma/prisma-service-order-repository.js'
import { PrismaClient } from '@prisma/client'
import { expect, it, vi } from 'vitest'
import { equipmentStatus } from '../src/lib/equipment.js'
import type { Actor } from '../src/domain.js'
import { AuthService } from '../src/use-cases/auth/auth-service.js'
import { ManageCollectionPreparationUseCase } from '../src/use-cases/collection-routes/manage-collection-preparation.js'
import { LocalPdfStorage } from '../src/lib/pdf-storage.js'
import { PrismaCollectionPreparationRepository } from '../src/repositories/prisma/prisma-collection-preparation-repository.js'
import { PrismaCollectionRoutesRepository } from '../src/repositories/prisma/prisma-collection-routes-repository.js'
import { equipmentTrace } from '../src/repositories/prisma/equipment-trace.js'
import type { CollectionPreparationRepository } from '../src/repositories/prisma/Iprisma/collection-preparation-repository.js'
import { MemoryAuth } from './memory-auth.js'

const actor = { id: randomUUID(), name: 'Equipe de testes' }
it('calcula vencimento, verificação reprovada e bloqueio por retirada', () => {
 const at = new Date('2026-12-07T15:00:00Z')
 const profile = { controls: { calibration: { initialLast: '2026-10-31', interval: 1, unit: 'MONTHS', warningDays: 30, block: true } } }
 expect(equipmentStatus({ active: true, profile }, [], false, at)).toMatchObject({
  calibrationDue: '2026-11-30', calibrationStatus: 'EXPIRED', blocking: true,
 })
 const record = { id: randomUUID(), kind: 'VERIFICATION', occurredAt: new Date('2026-12-06T15:00:00Z'), supersedesId: null, record: { result: 'FAILED' } }
 expect(equipmentStatus({ active: true, profile: { controls: {} } }, [record], false, at))
  .toMatchObject({ metrological: 'FAILED', operational: 'UNAVAILABLE', blocking: true })
 const healthy = {...record,id:randomUUID(),occurredAt:new Date('2026-12-07T09:00:00Z'),record:{result:'APPROVED'}}
 const release = {...record,id:randomUUID(),kind:'RELEASE',occurredAt:new Date('2026-12-07T10:00:00Z'),record:{}}
 expect(equipmentStatus({active:true,profile:{controls:{}}},[record,healthy],false,at).blocking).toBe(true)
 expect(equipmentStatus({active:true,profile:{controls:{}}},[record,healthy,release],false,at).blocking).toBe(false)
 const maintenance = {...record,id:randomUUID(),kind:'MAINTENANCE',record:{completedAt:'2026-12-06T16:00:00Z'}}
 expect(equipmentStatus({active:true,profile:{controls:{}}},[maintenance],false,at).functionalReleaseAllowed).toBe(true)
 expect(equipmentStatus({active:true,profile:{controls:{}}},[maintenance,record],false,at).functionalReleaseAllowed).toBe(false)
 expect(equipmentStatus({ active: true }, [], true, at)).toMatchObject({ operational: 'IN_USE', blocking: true })
})

it('separa administração cadastral, acesso entre laboratórios e autorização técnica', async () => {
 const lab = randomUUID()
 const other = randomUUID()
 const authRepository = new MemoryAuth()
 vi.spyOn(authRepository, 'laboratory').mockImplementation(async id => ({ id, slug: id, name: id, active: true }))
 const repository = { equipment: vi.fn(), equipmentCatalog: vi.fn(), importEquipment: vi.fn(), saveDevice: vi.fn(), addEvent: vi.fn() } as unknown as CollectionPreparationRepository
 const useCase = new ManageCollectionPreparationUseCase(new AuthService(authRepository), repository, new LocalPdfStorage('/tmp'))
 const user: Actor = { user: {...actor, email:'test@example.test', passwordHash:'', active:true, globalRole:'USER'},
  role: 'ANALISTA', sessionId: randomUUID(), laboratoryId: lab }
 await expect(useCase.execute({ actor: user, laboratoryId: other }, { action: 'equipment' })).rejects.toMatchObject({ status: 403 })
 await expect(useCase.execute({ actor: user }, { action: 'device', data: { code: '1', name: 'Medidor', type: 'Teste', active: true } }))
  .rejects.toMatchObject({ status: 403 })
 const admin = { ...user, role: 'ADMIN' as const }
 const batch = { action: 'import-equipment' as const, items: [{ catalogKey: 'phmetro-portatil', code: 'EQP-1', name: 'pHmetro' }] }
 await expect(useCase.execute({ actor: user }, { action: 'equipment-catalog' })).rejects.toMatchObject({ status: 403 })
 await expect(useCase.execute({ actor: user }, batch)).rejects.toMatchObject({ status: 403 })
 await expect(useCase.execute({ actor: admin, laboratoryId: other }, batch)).rejects.toMatchObject({ status: 403 })
 await useCase.execute({ actor: admin }, { action: 'equipment-catalog' })
 await useCase.execute({ actor: admin }, batch)
 expect(repository.equipmentCatalog).toHaveBeenCalledWith(lab)
 expect(repository.importEquipment).toHaveBeenCalledTimes(1)
 expect(repository.importEquipment).toHaveBeenCalledWith(lab, batch.items, actor)
 const release = { action: 'event', id: randomUUID(), data: {
  kind: 'RELEASE', occurredAt: new Date().toISOString(), responsible: actor.name, procedure: 'Análise', reason: 'Teste', standards: [],
 } } as const
 const releaseCommand = { ...release, data: { ...release.data, standards: [] } }
 await expect(useCase.execute({ actor: user }, { action: 'equipment' })).resolves.toMatchObject({canRelease:false})
 await expect(useCase.execute({ actor: admin }, { action: 'equipment' })).resolves.toMatchObject({canRelease:true})
 await expect(useCase.execute({ actor: user }, releaseCommand)).rejects.toMatchObject({ status: 403 })
 await expect(useCase.execute({ actor: admin, laboratoryId: other }, releaseCommand)).rejects.toMatchObject({ status: 403 })
 expect(repository.addEvent).not.toHaveBeenCalled()
 await useCase.execute({ actor: admin }, releaseCommand)
 expect(repository.addEvent).toHaveBeenCalledWith(lab,release.id,releaseCommand.data,actor,undefined)
})

it.runIf(process.env.RUN_POSTGRES_TESTS === 'true')('baixa padrões uma vez, bloqueia alocação duplicada e devolve com trilha', async () => {
 const url = new URL(process.env.DATABASE_URL ?? '')
 if (!['localhost','127.0.0.1','[::1]'].includes(url.hostname) || url.pathname !== '/iakilab_test')
  throw new Error('Use PostgreSQL local exclusivo iakilab_test.')
 const db = new PrismaClient()
 const lab = randomUUID()
 const other = randomUUID()
 const laboratoryId = { in: [lab, other] }
 const repository = new PrismaCollectionPreparationRepository(db)
 const routes = new PrismaCollectionRoutesRepository(db)
 const now = new Date()
 try {
  await db.laboratory.createMany({ data: [lab, other].map(id => ({ id, name:id, slug:id })) })
  const device = await repository.saveDevice(lab, undefined, { code:'EQP-001', name:'pHmetro', type:'pHmetro',
   active:true, profile:{usage:'BOTH',status:'AVAILABLE',controls:{}}, parameters:['pH','Temperatura'],
  }, actor)
  expect(await repository.equipment(lab, device.id)).toMatchObject({ devices:[{ parameters: expect.arrayContaining([
   expect.objectContaining({parameter:'pH'}), expect.objectContaining({parameter:'Temperatura'}),
  ]) }] })
  await expect(repository.equipment(other,device.id)).rejects.toMatchObject({ status:404 })
  const item = await db.stockItem.create({data:{laboratoryId:lab,name:'Padrão',unit:'mL',minimum:0}})
  const lot = await db.stockLot.create({data:{laboratoryId:lab,itemId:item.id,code:'P-1',balance:4,receivedOn:now,unitCost:1}})
  const event = {kind:'CALIBRATION' as const, requestId:randomUUID(), occurredAt:now.toISOString(), responsible:actor.name,
   procedure:'Procedimento de calibração', standards:[], stock:[{lotId:lot.id,quantity:'1.25'}]}
  await repository.addEvent(lab,device.id,event,actor)
  await repository.addEvent(lab,device.id,event,actor)
  await expect(repository.addEvent(lab,device.id,{...event,stock:[{lotId:lot.id,quantity:'0.5'}]},actor))
   .rejects.toMatchObject({code:'DUPLICATE_RECORD'})
  expect(await db.stockMovement.count({where:{laboratoryId:lab,deviceEventId:event.requestId}})).toBe(1)
  const remaining = await db.stockLot.findUniqueOrThrow({where:{id:lot.id}})
  expect(remaining.balance.toFixed()).toBe('2.75')
  const expired = await db.stockLot.create({data:{laboratoryId:lab,itemId:item.id,code:'P-0',balance:4,receivedOn:now,expiresOn:new Date('2000-01-01')}})
  await expect(repository.addEvent(lab,device.id,{...event,requestId:randomUUID(),stock:[{lotId:expired.id,quantity:'1'}]},actor))
   .rejects.toMatchObject({code:'STOCK_LOT_EXPIRED'})
  const first = await db.collectionRoute.create({data:{laboratoryId:lab,collector:'Coletor',plannedDate:now}})
  const second = await db.collectionRoute.create({data:{laboratoryId:lab,collector:'Colega',plannedDate:now}})
  const selection={deviceIds:[device.id],assignments:[]}
  await routes.dispatch(lab,first.id,{}, {name:actor.name,at:now},selection)
  await expect(routes.dispatch(lab,second.id,{}, {name:actor.name,at:now},selection)).rejects.toMatchObject({ status:409 })
  const trace=await db.$transaction(tx=>equipmentTrace(tx,lab,{deviceId:device.id,parameter:'pH',routeId:first.id,at:new Date()}))
  expect(trace).toMatchObject({code:'EQP-001',state:{blocking:false}})
  await repository.returnDevice(lab,device.id,first.id,'Sem avarias',false,actor)
  await routes.dispatch(lab,second.id,{}, {name:actor.name,at:now},selection)
  await repository.returnDevice(lab,device.id,second.id,'Avaria registrada',true,actor)
  expect(await repository.equipment(lab,device.id)).toMatchObject({devices:[{state:{operational:'MAINTENANCE',blocking:true}}]})
  const maintenance = await db.fieldDeviceEvent.findFirstOrThrow({ where: { laboratoryId:lab,deviceId:device.id,kind:'MAINTENANCE' } })
  const completedAt = new Date().toISOString()
  const nextAt = new Date(Date.now()+7*86400000).toISOString()
  const procedure = { occurredAt:maintenance.occurredAt.toISOString(), responsible:actor.name, procedure:'Reparo', standards:[] }
  await repository.addEvent(lab,device.id,{ ...procedure,kind:'MAINTENANCE',maintenanceType:'CORRECTIVE',completedAt,nextAt,
   supersedesId:maintenance.id,correctionReason:'Conclusão do reparo' },actor)
  expect(await repository.equipment(lab,device.id)).toMatchObject({devices:[{state:{operational:'UNAVAILABLE',blocking:true,
   maintenanceOpen:false,maintenanceReleasePending:true,maintenanceUpcoming:true,releaseEvidenceReady:false,functionalReleaseAllowed:true}}]})
  const release = { ...procedure,kind:'RELEASE' as const,reason:'Retorno ao uso' }
  await expect(repository.addEvent(lab,device.id,{...release,occurredAt:completedAt},actor))
   .rejects.toMatchObject({code:'EQUIPMENT_RELEASE_REQUIRES_EVIDENCE'})
  await repository.saveDevice(lab,device.id,{code:device.code,name:device.name,type:device.type,active:true,
   profile:{usage:'BOTH',status:'UNAVAILABLE',controls:{}}},actor)
  await repository.addEvent(lab,device.id,{...release,functionalCheck:true,occurredAt:new Date().toISOString()},actor)
  expect(await repository.equipment(lab,device.id)).toMatchObject({devices:[{state:{operational:'AVAILABLE',blocking:false,
   maintenanceReleasePending:false,maintenanceUpcoming:true},events:expect.arrayContaining([
    expect.objectContaining({kind:'RELEASE',record:expect.objectContaining({functionalCheck:true,reason:'Retorno ao uso'})}),
   ])}]})
 } finally {
  await db.stockMovement.deleteMany({where:{laboratoryId}})
  await db.stockLot.deleteMany({where:{laboratoryId}})
  await db.stockItem.deleteMany({where:{laboratoryId}})
  await db.fieldDeviceAllocation.deleteMany({where:{laboratoryId}})
  await db.collectionRoute.deleteMany({where:{laboratoryId}})
  await db.fieldDeviceParameter.deleteMany({where:{laboratoryId}})
  await db.fieldDeviceEvent.deleteMany({where:{laboratoryId}})
  await db.fieldDevice.deleteMany({where:{laboratoryId}})
  await db.laboratory.deleteMany({where:{id:laboratoryId}})
  await db.$disconnect()
 }
}, 30000)

it.runIf(process.env.RUN_POSTGRES_TESTS === 'true')('importa unidades com códigos próprios e preserva o controle metrológico', async () => {
 const url = new URL(process.env.DATABASE_URL ?? '')
 if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.pathname !== '/iakilab_test')
  throw new Error('Use PostgreSQL local exclusivo iakilab_test.')
 const db = new PrismaClient()
 const [lab, other] = [randomUUID(), randomUUID()]
 const laboratoryId = { in: [lab, other] }
 const prefix = 'test-' + randomUUID()
 const ph = prefix + '-phmetro'
 const turbidity = prefix + '-turbidimetro'
 const inactive = prefix + '-inativo'
 const repository = new PrismaCollectionPreparationRepository(db)
 const batch = [
  { catalogKey: ph, code: 'PH-01', name: 'pHmetro 1', parameters: ['pH'] },
  { catalogKey: ph, code: 'PH-02', name: 'pHmetro 2' },
  { catalogKey: turbidity, code: 'TURB-01', name: 'Turbidímetro' },
 ]
 try {
  await db.laboratory.createMany({ data: [
   { id: lab, name: 'LabMoura (teste local)', slug: lab }, { id: other, name: 'Outro laboratório', slug: other },
  ] })
  await db.equipmentCatalogItem.createMany({ data: [
   { key: ph, name: 'pHmetro portátil', type: 'pHmetro', usage: 'FIELD', suggestedParameters: ['pH'] },
   { key: turbidity, name: 'Turbidímetro portátil', type: 'Turbidímetro', usage: 'FIELD' },
   { key: inactive, name: 'Medidor inativo', type: 'Medidor', usage: 'FIELD', active: false },
  ].map(entry => ({ ...entry, category: 'Instrumentos de medição' })) })
  expect(await repository.equipmentCatalog(lab)).not.toEqual(expect.arrayContaining([expect.objectContaining({ key: inactive })]))
  const concurrent = await Promise.all([repository.importEquipment(lab, batch, actor), repository.importEquipment(lab, batch, actor)])
  expect(concurrent.map(result => result.results.map(row => row.status).join(',')).sort())
   .toEqual(['CODE_CONFLICT,CODE_CONFLICT,CODE_CONFLICT', 'CREATED,CREATED,CREATED'])
  const replay = await repository.importEquipment(lab, batch, actor)
  expect(replay.results).toEqual(batch.map((_, index) => ({ index, status: 'CODE_CONFLICT', deviceId: expect.any(String) })))
  const duplicate = { ...batch[0], code: 'DUP' }
  const rejected = await repository.importEquipment(lab, [duplicate, duplicate, {
   ...duplicate, catalogKey: inactive, code: 'INATIVO',
  }], actor)
  expect(rejected.results.map(row => row.status)).toEqual(['DUPLICATE_CODE', 'DUPLICATE_CODE', 'INACTIVE'])
  expect(await db.fieldDevice.count({ where: { laboratoryId: lab } })).toBe(3)
  expect(await repository.equipmentCatalog(lab)).toEqual(expect.arrayContaining([expect.objectContaining({ key: ph, registeredCount: 2 })]))
  expect(await repository.importEquipment(other, [batch[0]], actor))
   .toMatchObject({ results: [{ status: 'CREATED' }] })
  const device = await db.fieldDevice.findUniqueOrThrow({
   where: { laboratoryId_code: { laboratoryId: lab, code: 'PH-01' } }, include: { events: true, parameters: true },
  })
  expect(device).toMatchObject({ type: 'pHmetro', catalogKey: ph, serial: null, parameters: [{ parameter: 'pH' }] })
  expect(device.events.map(event => event.kind)).toEqual(['AUDIT'])
  expect(await db.fieldDeviceParameter.count({ where: { laboratoryId: lab, device: { code: 'PH-02' } } })).toBe(0)
  await expect(repository.equipment(other, device.id)).rejects.toMatchObject({ status: 404 })
  await db.equipmentCatalogItem.update({ where: { key: ph }, data: { active: false, name: 'Outro nome' } })
  expect(await db.fieldDevice.findUnique({ where: { id: device.id } })).toMatchObject({ name: 'pHmetro 1', catalogKey: ph })
  const now = new Date()
  await repository.saveRules(lab, [{ condition: 'CALIBRATION_MISSING', action: 'BLOCK', deviceType: 'pHmetro' }])
  const route = await db.collectionRoute.create({ data: { laboratoryId: lab, plannedDate: now, collector: actor.name } })
  const selection = { deviceIds: [device.id], assignments: [] }
  expect(await repository.evaluate(lab, route.id, selection, false)).toMatchObject({
   issues: expect.arrayContaining([expect.objectContaining({ condition: 'CALIBRATION_MISSING', action: 'BLOCK' })]),
  })
  await repository.addEvent(lab, device.id, {
   kind: 'CALIBRATION', occurredAt: now.toISOString(), responsible: actor.name, procedure: 'Calibração de teste', standards: [],
  }, actor)
  expect(await repository.evaluate(lab, route.id, selection, false)).not.toMatchObject({
   issues: expect.arrayContaining([expect.objectContaining({ condition: 'CALIBRATION_MISSING' })]),
  })
 } finally {
  await db.dispatchRule.deleteMany({ where: { laboratoryId } })
  await db.collectionRoute.deleteMany({ where: { laboratoryId } })
  await db.fieldDeviceParameter.deleteMany({ where: { laboratoryId } })
  await db.fieldDeviceEvent.deleteMany({ where: { laboratoryId } })
  await db.fieldDevice.deleteMany({ where: { laboratoryId } })
  await db.equipmentCatalogItem.deleteMany({ where: { key: { in: [ph, turbidity, inactive] } } })
  await db.laboratory.deleteMany({ where: { id: laboratoryId } })
  await db.$disconnect()
 }
}, 15000)

it.runIf(process.env.RUN_POSTGRES_TESTS === 'true')('libera o equipamento no encerramento da última OS vinculada à rota', async () => {
 const url = new URL(process.env.DATABASE_URL ?? '')
 if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.pathname !== '/iakilab_test')
  throw new Error('Use PostgreSQL local exclusivo iakilab_test.')
 const db = new PrismaClient()
 const lab = randomUUID()
 const laboratoryId = lab
 const orders = new PrismaServiceOrderRepository(db)
 const equipment = new PrismaCollectionPreparationRepository(db)
 const routes = new PrismaCollectionRoutesRepository(db)
 const receipt = { boxes: [], samples: [] }
 const now = new Date()
 const reconcile = await readFile(new URL('../prisma/migrations/202612080004_release_equipment_after_order_close/migration.sql', import.meta.url), 'utf8')
 try {
  await db.laboratory.create({ data: { id: lab, name: 'LabMoura (teste local)', slug: lab } })
  const [firstOrder, secondOrder] = await Promise.all(['OS-1', 'OS-2'].map(number => db.serviceOrder.create({
   data: { laboratoryId, number, sampleOrigin: 'OWN_COLLECTION', collectionDocumentsPrintedAt: now },
  })))
  const createRoute = () => db.collectionRoute.create({ data: { laboratoryId, collector: actor.name, plannedDate: now } })
  const route = await createRoute()
  const nextRoute = await createRoute()
  for (const [position, order] of [firstOrder, secondOrder].entries()) {
   const sample = await db.sample.create({ data: {
    laboratoryId, serviceOrderId: order.id, identification: 'AM-' + position, type: 'Água',
    origin: 'Coleta própria', status: 'Planejada', analyses: [],
   } })
   const stop = await db.collectionStop.create({ data: {
    laboratoryId, routeId: route.id, position, location: 'Ponto ' + position,
    sampleCode: sample.identification, sheet: 'Ficha', bottles: 1,
    ...(position === 0 && { serviceOrderId: order.id, sampleId: sample.id }),
   } })
   if (position === 1) await db.collectionBottle.create({ data: {
    laboratoryId, stopId: stop.id, sampleId: sample.id, number: 1,
   } })
  }
  const device = await equipment.saveDevice(lab, undefined, { code: 'PH-1', name: 'Medidor', type: 'pHmetro', active: true })
  const damaged = await equipment.saveDevice(lab, undefined, { code: 'PH-2', name: 'Medidor', type: 'pHmetro', active: true })
  const allocation = (deviceId: string, routeId = route.id) => db.fieldDeviceAllocation.findUniqueOrThrow({
   where: { laboratoryId_deviceId_routeId: { laboratoryId, deviceId, routeId } },
  })
  const dispatch = (routeId: string, deviceIds: string[]) =>
   routes.dispatch(lab, routeId, {}, { name: actor.name, at: new Date() }, { deviceIds, assignments: [] })
  await dispatch(route.id, [device.id, damaged.id])
  await db.collectionStop.updateMany({
   where: { laboratoryId, routeId: route.id },
   data: { outcome: 'NOT_COLLECTED', reason: 'Ponto indisponível', executedBy: actor.name, executedAt: new Date() },
  })
  await equipment.returnDevice(lab, damaged.id, route.id, 'Avaria registrada', true, actor)
  const manualReturn = await allocation(damaged.id)
  await orders.receiveOrder(lab, firstOrder.id, { ...receipt, close: false }, actor)
  expect((await allocation(device.id)).returnedAt).toBeNull()
  await orders.receiveOrder(lab, firstOrder.id, { ...receipt, close: true }, actor)
  await db.$executeRawUnsafe(reconcile)
  expect((await allocation(device.id)).returnedAt).toBeNull()
  await expect(dispatch(nextRoute.id, [device.id])).rejects.toMatchObject({ status: 409 })
  await orders.receiveOrder(lab, secondOrder.id, { ...receipt, close: true }, actor)
  expect(await allocation(device.id)).toMatchObject({
   returnedAt: expect.any(Date), returnedBy: actor.name, returnCondition: 'Liberação automática após encerramento da OS',
  })
  expect(await allocation(damaged.id)).toEqual(manualReturn)
  await expect(dispatch(nextRoute.id, [damaged.id])).rejects.toMatchObject({ status: 409 })
  // Simulate a completed historical route that still has an open reservation.
  await db.fieldDeviceAllocation.update({
   where: { laboratoryId_deviceId_routeId: { laboratoryId, deviceId: device.id, routeId: route.id } },
   data: { returnedAt: null, returnedBy: null, returnCondition: null },
  })
  await db.$executeRawUnsafe(reconcile)
  expect(await allocation(device.id)).toMatchObject({ returnedAt: expect.any(Date), returnedBy: 'Sistema' })
  await dispatch(nextRoute.id, [device.id])
  await db.$executeRawUnsafe(reconcile)
  expect((await allocation(device.id, nextRoute.id)).returnedAt).toBeNull()
 } finally {
  await db.fieldDeviceAllocation.deleteMany({ where: { laboratoryId } })
  await db.fieldDeviceEvent.deleteMany({ where: { laboratoryId } })
  await db.fieldDevice.deleteMany({ where: { laboratoryId } })
  await db.collectionBottle.deleteMany({ where: { laboratoryId } })
  await db.collectionStop.deleteMany({ where: { laboratoryId } })
  await db.collectionRoute.deleteMany({ where: { laboratoryId } })
  await db.sample.deleteMany({ where: { laboratoryId } })
  await db.serviceOrder.deleteMany({ where: { laboratoryId } })
  await db.laboratory.delete({ where: { id: lab } })
  await db.$disconnect()
 }
}, 15000)
