import { equipmentTrace } from './equipment-trace.js'
import { lockPreparation } from './collection-preparation-evaluation.js'
import { allocateFieldSampleNumbers } from './allocate-field-sample-numbers.js'
import { fieldProfile } from '../../lib/field-record-input.js'
import { randomUUID } from 'node:crypto'
import type { Prisma, PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import type { CollectionPlanningRepository, FieldExecution, FieldExecutionEntry, FieldPlan, RecurringPlan } from './Iprisma/collection-planning-repository.js'
import { recurringPlan } from '../../lib/collection-planning-input.js'

function datesForMonth(month: string, recurrence: string, day: number) {
 const cursor = new Date(month + '-01T00:00:00Z')
 const result: Date[] = []
 while (cursor.toISOString().slice(0,7) === month) {
  if ((recurrence === 'WEEKLY' ? cursor.getUTCDay() : cursor.getUTCDate()) === day) result.push(new Date(cursor))
  cursor.setUTCDate(cursor.getUTCDate()+1)
 }
 return result
}

export async function collectionCollector(tx: Prisma.TransactionClient, laboratoryId: string, userId: string) {
 const membership = await tx.laboratoryMembership.findFirst({
  where: { laboratoryId, userId, active: true, user: { active: true }, role: { in: ['ADMIN','ANALISTA'] } },
  select: { user: { select: { name: true } } },
 })
 if (!membership) throw new AppError(409, 'COLLECTION_INVALID_COLLECTOR')
 return membership.user.name
}

export class PrismaCollectionPlanningRepository implements CollectionPlanningRepository {
 constructor(private db: PrismaClient) {}

 async collectors(laboratoryId: string) {
  return (await this.db.laboratoryMembership.findMany({
   where: { laboratoryId, active:true, user:{active:true}, role:{in:['ADMIN','ANALISTA']} },
   select:{user:{select:{id:true,name:true}}}, orderBy:{user:{name:'asc'}},
  })).map(row=>row.user)
 }

 plans(laboratoryId: string) {
  return this.db.collectionPlan.findMany({where:{laboratoryId},orderBy:{name:'asc'}})
 }

 savePlan(laboratoryId: string, input: RecurringPlan, id?: string) {
  return this.db.$transaction(async tx=>{
   await collectionCollector(tx,laboratoryId,input.collectorId)
   if (!id) return tx.collectionPlan.create({data:{...input,laboratoryId}})
   const existing=await tx.collectionPlan.findUnique({where:{laboratoryId_id:{laboratoryId,id}},select:{id:true}})
   if(!existing)throw new AppError(404,'RECORD_NOT_FOUND')
   return tx.collectionPlan.update({where:{laboratoryId_id:{laboratoryId,id}},data:input})
  })
 }

 private async createRoute(tx: Prisma.TransactionClient, laboratoryId: string,
  input: FieldPlan, name: string, planId?: string, serviceOrderId?: string,
 ) {
  const route=await tx.collectionRoute.create({
   data:{laboratoryId, name:input.name, plannedDate:input.plannedDate, collectorId:input.collectorId, collector:name,
    planId, occurrenceDate:planId?input.plannedDate:undefined},
   select:{id:true},
  })
  const stops=input.points.map((point,position)=>({
   id:randomUUID(), laboratoryId, routeId:route.id, position, locality:point.locality,
   location:point.location, collectionType:point.collectionType, referencePoint:point.referencePoint,
   pointCode:point.pointCode,interestedParty:point.interestedParty,protocol:point.protocol,sheet:point.location, sampleCode:'',
   bottles:point.samples.reduce((sum,sample)=>sum+sample.bottles,0),
  }))
  const samples=input.points.flatMap((point,index)=>point.samples.map(sample=>{
   const id=randomUUID()
   return {id, laboratoryId, serviceOrderId, stopId:stops[index].id,
    externalIdentification:sample.externalIdentification, type:sample.type, collectionPoint:point.location,
    origin:'Coleta própria', status:'Planejada', analyses:[], bottles:sample.bottles}
  }))
  const numbers = await allocateFieldSampleNumbers(tx, laboratoryId, samples.length)
  await tx.collectionStop.createMany({data:stops})
  await tx.sample.createMany({data:samples.map(({stopId,bottles,...sample},index)=>({...sample, identification:numbers[index]}))})
  await tx.collectionBottle.createMany({data:samples.flatMap(({id,stopId,bottles})=>
   Array.from({length:bottles},(_,index)=>({laboratoryId,stopId,sampleId:id,number:index+1}))
  )})
  return route
 }

 createField(laboratoryId: string,input: FieldPlan & { orderId?: string }) {
  return this.db.$transaction(async tx=>{
   if(input.orderId){
    const orders = await tx.$queryRaw<{ id: string }[]>`
     SELECT id FROM "ServiceOrder" WHERE "laboratoryId"=${laboratoryId}::uuid AND id=${input.orderId}::uuid
      AND "sampleOrigin"='OWN_COLLECTION' AND "operationalClosedAt" IS NULL FOR UPDATE`
    if(!orders.length)throw new AppError(409,'ORDER_PLANNING_UNAVAILABLE')
    await resetOrderCollectionChecks(tx,laboratoryId,input.orderId)
   }
   return this.createRoute(tx,laboratoryId,input,await collectionCollector(tx,laboratoryId,input.collectorId),undefined,input.orderId)
  })
 }

 generate(laboratoryId: string,id: string,month: string) {
  return this.db.$transaction(async tx=>{
   // The plan row serializes generation and edits. Occurrence keys retain the original planned date.
   await tx.$queryRaw`SELECT id FROM "CollectionPlan" WHERE id=${id}::uuid AND "laboratoryId"=${laboratoryId}::uuid FOR UPDATE`
   const saved=await tx.collectionPlan.findUnique({where:{laboratoryId_id:{laboratoryId,id}}})
   if(!saved)throw new AppError(404,'RECORD_NOT_FOUND')
   const {name,collectorId,recurrence,day,points}=recurringPlan.parse({
    name:saved.name,collectorId:saved.collectorId,recurrence:saved.recurrence,day:saved.day,points:saved.points,
   })
   const collectorName=await collectionCollector(tx,laboratoryId,collectorId)
   const dates=datesForMonth(month,recurrence,day)
   const existing=await tx.collectionRoute.findMany({
    where:{laboratoryId,planId:id,occurrenceDate:{in:dates}},select:{occurrenceDate:true},
   })
   const used=new Set(existing.map(row=>row.occurrenceDate?.getTime()))
   const missing=dates.filter(date=>!used.has(date.getTime()))
   for(const plannedDate of missing)await this.createRoute(tx,laboratoryId,{name,collectorId,plannedDate,points},collectorName,id)
   return {created:missing.length}
  },{timeout:20000})
 }

 async options(laboratoryId:string) {
  const [services,sampleTypes]=await Promise.all([
   this.db.serviceOrder.groupBy({by:['requestedService'],where:{laboratoryId,requestedService:{not:null}},
    orderBy:{requestedService:'asc'},take:250}),
   this.db.sample.groupBy({by:['type'],where:{laboratoryId,active:true},
    orderBy:{type:'asc'},take:250}),
  ])
  return {
   services:services.flatMap(row=>row.requestedService?.trim()?[row.requestedService.trim()]:[]),
   sampleTypes:sampleTypes.map(row=>row.type.trim()).filter(Boolean),
  }
 }

 async executeFieldBatch(laboratoryId:string,orderId:string,entries:FieldExecutionEntry[],actor:{id:string;name:string}) {
  await this.db.$transaction(async tx=>{
   const [order]=await tx.$queryRaw<{operationalClosedAt:Date|null;collectionDocumentsPrintedAt:Date|null}[]>`
    SELECT "operationalClosedAt", "collectionDocumentsPrintedAt" FROM "ServiceOrder"
    WHERE id=${orderId}::uuid AND "laboratoryId"=${laboratoryId}::uuid FOR UPDATE`
   if(!order)throw new AppError(404,'RECORD_NOT_FOUND')
   if(order.operationalClosedAt)throw new AppError(409,'ORDER_ALREADY_CLOSED')
   if(!order.collectionDocumentsPrintedAt)throw new AppError(409,'ORDER_PRINTING_REQUIRED')
   const sorted=[...entries].sort((a,b)=>a.stopId.localeCompare(b.stopId))
   const count=await tx.collectionStop.count({where:{laboratoryId,
    OR:sorted.map(({routeId,stopId})=>({id:stopId,routeId})),
    plannedBottles:{some:{sample:{serviceOrderId:orderId,active:true}}},
   }})
   if(count!==entries.length)throw new AppError(409,'ORDER_BULK_POINTS_CHANGED')
   if(sorted.some(({input})=>input.fieldRecord?.measurements.some(row=>row.equipmentId)))
    await lockPreparation(tx,laboratoryId)
   for(const {routeId,stopId,input} of sorted)await this.recordField(tx,laboratoryId,routeId,stopId,input,actor)
  },{timeout:30000})
 }

 async executeField(laboratoryId:string,routeId:string,id:string,input:FieldExecution,actor:{id:string;name:string}) {
  await this.db.$transaction(async tx=>{
   if(input.fieldRecord?.measurements.some(row=>row.equipmentId)) await lockPreparation(tx,laboratoryId)
   await this.recordField(tx,laboratoryId,routeId,id,input,actor)
  })
 }

 private async recordField(tx:Prisma.TransactionClient,laboratoryId:string,routeId:string,id:string,input:FieldExecution,actor:{id:string;name:string}) {
  const updated=await tx.collectionStop.updateMany({
   where:{laboratoryId,routeId,id,sampleId:null,outcome:null,route:{dispatchedAt:{not:null},completedAt:null}},
   data:{outcome:input.outcome,reason:input.reason,collectedAt:input.collectedAt,observations:input.observations,
    executedAt:new Date(),executedBy:actor.name},
  })
  if(!updated.count)throw new AppError(409,'COLLECTION_STOP_NOT_EXECUTABLE')
  const planned=await tx.collectionBottle.findMany({where:{laboratoryId,stopId:id}})
  const key=({sampleId,number}:{sampleId:string;number:number})=>sampleId+':'+number
  const valid=new Set(planned.map(key))
  const selected=new Set(input.bottles.map(key))
  if(selected.size!==input.bottles.length||[...selected].some(code=>!valid.has(code))||
   (input.outcome==='COLLECTED'&&selected.size!==valid.size)||
   (input.outcome==='PARTIAL'&&(selected.size===0||selected.size===valid.size)))
   throw new AppError(400,'COLLECTION_INVALID_BOTTLES')
  const stop=await tx.collectionStop.findUniqueOrThrow({where:{laboratoryId_id:{laboratoryId,id}},select:{collectionType:true}})
  const profile=stop.collectionType&&await tx.fieldProfile.findUnique({
   where:{laboratoryId_collectionType:{laboratoryId,collectionType:stop.collectionType}},
  })
  const parameters=profile?fieldProfile.parse({collectionType:profile.collectionType,parameters:profile.parameters}).parameters:[]
  if(parameters.length||input.fieldRecord){
   const record=input.fieldRecord
   if(!record)throw new AppError(400,'FIELD_RECORD_REQUIRED')
   const collectorName=await collectionCollector(tx,laboratoryId,record.collectorId)
   const collectedSamples=[...new Set(input.bottles.map(row=>row.sampleId))]
   const expected=parameters.flatMap(parameter=>(parameter.level==='POINT'?[undefined]:collectedSamples)
    .map(sampleId=>({parameter,sampleId,key:parameter.name+':'+(sampleId??'')})))
   const used=new Set<string>()
   const measurements=await Promise.all(record.measurements.map(async row=>{
    const key=row.parameter+':'+(row.sampleId??'')
    const config=expected.find(item=>item.key===key)
    if(!config||used.has(key)||(input.outcome==='NOT_COLLECTED'&&!row.notApplicable))
     throw new AppError(400,'FIELD_MEASUREMENT_INVALID')
    used.add(key)
    const equipment = row.equipmentId && row.measuredAt ? await equipmentTrace(tx, laboratoryId, {
     deviceId: row.equipmentId, parameter: row.parameter, at: new Date(row.measuredAt), routeId,
    }) : undefined
    return {...row,equipment,unit:config.parameter.unit,level:config.parameter.level,author:actor}
   }))
   if(input.outcome!=='NOT_COLLECTED'&&expected.some(item=>item.parameter.required&&
    !record.measurements.some(row=>row.parameter===item.parameter.name&&row.sampleId===item.sampleId&&row.value!==undefined)))
    throw new AppError(400,'FIELD_MEASUREMENT_REQUIRED')
   await tx.collectionStop.update({where:{laboratoryId_id:{laboratoryId,id}},data:{fieldRecord:{
    ...record,collectorName,measurements,author:actor,recordedAt:new Date().toISOString(),
   }}})
  }
  if(!selected.size)return
  await tx.collectionBottle.updateMany({where:{laboratoryId,stopId:id,OR:input.bottles},data:{collected:true}})
  await tx.sample.updateMany({
   where:{laboratoryId,id:{in:input.bottles.map(bottle=>bottle.sampleId)},collectedAt:null},
   data:{collectedAt:input.collectedAt,status:'Aguardando recebimento'},
  })
 }

 async link(laboratoryId:string,routeId:string,orderId:string,sampleIds:string[]) {
  await this.db.$transaction(async tx=>{
   const orders=await tx.$queryRaw<{operationalClosedAt: Date | null}[]>`
    SELECT "operationalClosedAt" FROM "ServiceOrder"
    WHERE "laboratoryId"=${laboratoryId}::uuid AND id=${orderId}::uuid FOR UPDATE`
   if(!orders.length)throw new AppError(404,'RECORD_NOT_FOUND')
   if(orders[0].operationalClosedAt)throw new AppError(409,'ORDER_ALREADY_CLOSED')
   const ids=[...sampleIds].sort()
   await tx.$queryRaw`SELECT id FROM "Sample" WHERE "laboratoryId"=${laboratoryId}::uuid
     AND id=ANY(${ids}::uuid[]) ORDER BY id FOR UPDATE`
   const eligible:Prisma.SampleWhereInput={
    laboratoryId,id:{in:ids},active:true,
    OR:[
     {serviceOrderId:orderId,collectionBottles:{some:{stop:{routeId}}}},
     {serviceOrderId:null,collectionBottles:{some:{
      stop:{routeId},OR:[{collected:true},{stop:{outcome:null}}],
     }}},
    ],
   }
   if(await tx.sample.count({where:eligible})!==ids.length)
    throw new AppError(409,'COLLECTION_ORDER_LINK_CONFLICT')
   const changed=await tx.sample.updateMany({where:{...eligible,serviceOrderId:null},data:{serviceOrderId:orderId}})
   if(changed.count)await resetOrderCollectionChecks(tx,laboratoryId,orderId)
  })
 }

 async complete(laboratoryId:string,id:string) {
  const result=await this.db.collectionRoute.updateMany({
   where:{laboratoryId,id,completedAt:null,dispatchedAt:{not:null},stops:{some:{},every:{outcome:{not:null}}}},
   data:{completedAt:new Date()},
  })
  if(!result.count)throw new AppError(409,'COLLECTION_EXECUTION_PENDING')
 }
}

function resetOrderCollectionChecks(tx: Prisma.TransactionClient, laboratoryId: string, id: string) {
 return tx.serviceOrder.update({
  where:{laboratoryId_id:{laboratoryId,id}},
  data:{collectionPlanConfirmedAt:null,collectionDocumentsPrintedAt:null},
 })
}
