import { allocateFieldSampleNumbers } from './allocate-field-sample-numbers.js'
import { randomUUID } from 'node:crypto'
import { Prisma, type PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import type { BoxReceiptInput, FieldProfileInput } from '../../lib/field-record-input.js'
import type { Correction, CorrectionKind, FieldOperationsRepository, RecollectionPlan } from './Iprisma/field-operations-repository.js'
import { collectionCollector } from './prisma-collection-planning-repository.js'

export class PrismaFieldOperationsRepository implements FieldOperationsRepository {
 constructor(private db:PrismaClient) {}

 corrections(laboratoryId:string,kind:CorrectionKind,targetId:string){
  return this.db.fieldCorrection.findMany({where:{laboratoryId,kind,targetId},orderBy:{recordedAt:'asc'}})
 }

 addCorrection(laboratoryId:string,kind:CorrectionKind,id:string,data:Correction,actor:{id:string;name:string}){
  return this.db.$transaction(async tx=>{
   const target = kind==='FIELD'
    ? await tx.collectionStop.findFirst({where:{laboratoryId,id,fieldRecord:{not:Prisma.DbNull}},select:{id:true}})
    : kind==='BOX'
    ? await tx.collectionRoute.findFirst({where:{laboratoryId,id,boxReceipt:{not:Prisma.DbNull}},select:{id:true}})
    : await tx.sample.findFirst({where:{laboratoryId,id,inspectionDecision:{not:null}},select:{id:true}})
   if(!target)throw new AppError(404,'RECORD_NOT_FOUND')
   return tx.fieldCorrection.create({data:{
    ...data,laboratoryId,targetId:id,kind,authorId:actor.id,authorName:actor.name,
   }})
  })
 }

 profiles(laboratoryId:string){
  return this.db.fieldProfile.findMany({where:{laboratoryId},orderBy:{collectionType:'asc'}})
 }
 saveProfile(laboratoryId:string,{collectionType,parameters}:FieldProfileInput){
  return this.db.fieldProfile.upsert({
   where:{laboratoryId_collectionType:{laboratoryId,collectionType}},
   update:{parameters},create:{laboratoryId,collectionType,parameters},
  })
 }

 async receiveBox(laboratoryId:string,id:string,data:BoxReceiptInput,actor:{id:string;name:string}){
  return receiveCollectionBox(this.db,laboratoryId,id,data,actor)
 }

 recollect(laboratoryId:string,sampleId:string,plan:RecollectionPlan,actor:{id:string;name:string}){
  return this.db.$transaction(async tx=>{
   const original=await tx.sample.findUnique({
    where:{laboratoryId_id:{laboratoryId,id:sampleId}},
    include:{replacement:{select:{id:true}},collectionBottles:{
     orderBy:[{collected:'desc'},{stopId:'asc'}],select:{stop:{select:{
      locality:true,location:true,collectionType:true,referencePoint:true,pointCode:true,interestedParty:true,protocol:true,bottles:true,
     }},stopId:true},
    }},
   })
   if(!original)throw new AppError(404,'RECORD_NOT_FOUND')
   if(original.inspectionDecision!=='REJECTED'||original.replacement)
    throw new AppError(409,'FIELD_RECOLLECTION_UNAVAILABLE')
   let routeId:string
   let position=0
   if('routeId' in plan){
    const rows=await tx.$queryRaw<{id:string}[]>`
     SELECT id FROM "CollectionRoute" WHERE id=${plan.routeId}::uuid AND "laboratoryId"=${laboratoryId}::uuid
      AND "dispatchedAt" IS NULL FOR UPDATE`
    if(!rows.length)throw new AppError(409,'COLLECTION_ROUTE_NOT_EDITABLE')
    routeId=plan.routeId
    const last=await tx.collectionStop.aggregate({where:{laboratoryId,routeId},_max:{position:true}})
    position=(last._max.position??-1)+1
    if(position>=50)throw new AppError(409,'COLLECTION_ROUTE_NOT_EDITABLE')
   }else{
    const collector=await collectionCollector(tx,laboratoryId,plan.collectorId)
    const route=await tx.collectionRoute.create({
     data:{laboratoryId,collector,collectorId:plan.collectorId,plannedDate:plan.plannedDate,name:'Recoleta · '+original.identification},
     select:{id:true},
    })
    routeId=route.id
   }
   const source=original.collectionBottles[0]
   const location=source?.stop.location||original.collectionPoint||
    [original.property,original.plot,original.depth].filter(Boolean).join(' · ')||original.identification
   const bottles=source?original.collectionBottles.filter(row=>row.stopId===source.stopId).length:1
   const id=randomUUID()
   const [identification] = await allocateFieldSampleNumbers(tx, laboratoryId, 1)
   const sample=await tx.sample.create({data:{
    id,laboratoryId,identification,type:original.type,origin:'Coleta própria',
    status:'Planejada',collectionPoint:location,analyses:original.analyses,recollectionOfId:sampleId,
   }})
   const stop=await tx.collectionStop.create({data:{
    laboratoryId,routeId,position,location,locality:source?.stop.locality,
    collectionType:source?.stop.collectionType||'Recoleta de '+original.type,
    referencePoint:source?.stop.referencePoint,pointCode:source?.stop.pointCode,
    interestedParty:source?.stop.interestedParty,protocol:source?.stop.protocol,
    sheet:location,sampleCode:'',bottles,recollectionRecord:{author:actor,recordedAt:new Date().toISOString()},
   }})
   await tx.collectionBottle.createMany({data:Array.from({length:bottles},(_,index)=>({
    laboratoryId,stopId:stop.id,sampleId:id,number:index+1,
   }))})
   return {routeId,sampleId:id,identification:sample.identification}
  })
 }
}

export async function receiveCollectionBox(
 tx: Prisma.TransactionClient, laboratoryId:string, id:string, data:BoxReceiptInput, actor:{id:string;name:string},
) {
  const updated=await tx.collectionRoute.updateMany({
   where:{id,laboratoryId,dispatchedAt:{not:null},boxReceipt:{equals:Prisma.DbNull},
    stops:{some:{plannedBottles:{some:{collected:true}}}}},
   data:{boxReceipt:{...data,author:actor,recordedAt:new Date().toISOString()}},
  })
  if(!updated.count)throw new AppError(409,'FIELD_BOX_RECEIPT_UNAVAILABLE')
}
