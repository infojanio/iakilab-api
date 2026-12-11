import { bottleLabel,bottleLabelSelect,type BottleReference } from './bottle-label-data.js'
import { equipmentTrace } from './equipment-trace.js'
import { lockPreparation, snapshotJson } from './collection-preparation-evaluation.js'
import { Prisma, type PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import type { CreateSampleData, SamplesRepository, SampleData, SampleWorkflow } from './Iprisma/samples-repository.js'

export class PrismaSamplesRepository implements SamplesRepository {
  constructor(private db: PrismaClient) {}

  async listSamples(laboratoryId: string) {
    const samples = await this.db.sample.findMany({
      where: { laboratoryId, active: true, collectedAt: { not: null } },
      orderBy: [{ collectedAt: 'desc' }, { id: 'desc' }],
      include: { collectionBottles: { take: 1, select: { number: true } } },
    })
    return samples.map(({ collectionBottles, ...sample }) => ({ ...sample, fieldCollection: collectionBottles.length > 0 }))
  }

  async sample(laboratoryId: string, id: string) {
    const record = await this.db.sample.findFirst({
      where: { laboratoryId, id, active: true, collectedAt: { not: null } },
      include: { collectionBottles: {
        where: { collected: true }, orderBy: { number: 'asc' }, select: { number: true,stop:{select:{
          location:true,locality:true,fieldRecord:true,collectedAt:true,route:{select:{id:true,name:true,boxReceipt:true}},
        }} },
      } },
    })
    if (!record) return null
    const { collectionBottles, ...sample } = record
    const fieldVisits = [...new Map(collectionBottles.map(({stop})=>[stop.route.id,stop])).values()]
      .map(stop=>({...stop,bottles:collectionBottles.filter(row=>row.stop.route.id===stop.route.id).map(row=>row.number)}))
    const recollectionHistory = sample.inspectionDecision==='REJECTED'||sample.recollectionOfId
      ? await this.db.$queryRaw<{id:string;identification:string;recollectionOfId:string|null;inspectionDecision:string|null;routeId:string|null}[]>`
        WITH RECURSIVE ancestors AS (
          SELECT id,"recollectionOfId" FROM "Sample" WHERE id=${id}::uuid AND "laboratoryId"=${laboratoryId}::uuid
          UNION ALL SELECT s.id,s."recollectionOfId" FROM "Sample" s JOIN ancestors a ON a."recollectionOfId"=s.id
          WHERE s."laboratoryId"=${laboratoryId}::uuid
        ), attempts AS (
          SELECT id,0 AS depth FROM ancestors WHERE "recollectionOfId" IS NULL
          UNION ALL SELECT s.id,a.depth+1 FROM "Sample" s JOIN attempts a ON s."recollectionOfId"=a.id
          WHERE s."laboratoryId"=${laboratoryId}::uuid
        )
        SELECT s.id,s.identification,s."recollectionOfId",s."inspectionDecision",s."inspectionReason",
          (SELECT st."routeId" FROM "CollectionBottle" b JOIN "CollectionStop" st
           ON st.id=b."stopId" AND st."laboratoryId"=b."laboratoryId"
           WHERE b."sampleId"=s.id AND b."laboratoryId"=s."laboratoryId" ORDER BY (st."previousStopId" IS NOT NULL),st.id LIMIT 1) AS "routeId"
        FROM attempts a JOIN "Sample" s ON s.id=a.id AND s."laboratoryId"=${laboratoryId}::uuid ORDER BY a.depth
      ` : []
    return { ...sample, fieldBottles: collectionBottles.map(bottle => bottle.number), fieldVisits, recollectionHistory }
  }

  async sampleLabels(laboratoryId: string, ids: string[]) {
    const rows = await this.db.sample.findMany({
      where: { laboratoryId, active: true, collectedAt: { not: null }, id: { in: ids } },
      select: {
        id: true,
        identification: true,
        origin: true,
        serviceOrder: { select: { number: true } },
        collectionBottles: {
          where: { collected: true }, orderBy: { number: 'asc' },
          select: { number: true, stop: { select: { location: true } } },
        },
        collectionStops: {
          where: { outcome: 'COLLECTED' }, orderBy: [{ collectedAt: 'desc' }, { executedAt: 'desc' }, { id: 'asc' }], take: 1,
          select: { bottles: true, location: true },
        },
      },
    })
    return rows.map(({ serviceOrder, collectionBottles, collectionStops, ...label }) => {
      const legacy = collectionStops[0]
      const bottles = collectionBottles.length
        ? collectionBottles.map(({ number, stop }) => ({ number, location: stop.location }))
        : legacy ? Array.from({ length: legacy.bottles }, (_, index) => ({ number: index + 1, location: legacy.location })) : []
      return {
        ...label,
        ...(serviceOrder && { serviceOrderNumber: serviceOrder.number }),
        ...(bottles.length && { bottles }),
      }
    })
  }

  async detailedSampleLabels(laboratoryId:string,ids:string[]) {
    const rows=await this.db.sample.findMany({where:{laboratoryId,active:true,collectedAt:{not:null},id:{in:ids}},
      select:{id:true,identification:true,origin:true,type:true,collectedAt:true,collectionPoint:true,depth:true,plot:true,property:true,
        laboratory:{select:{name:true}},serviceOrder:{select:{number:true}},
        collectionBottles:{where:{collected:true},orderBy:[{number:'asc'},{stopId:'asc'}],select:bottleLabelSelect},
        collectionStops:{where:{outcome:'COLLECTED'},orderBy:[{collectedAt:'desc'},{executedAt:'desc'},{id:'asc'}],take:1,
          select:{bottles:true,location:true,pointCode:true}},
      }})
    return rows.map(({id,identification,origin,laboratory,serviceOrder,collectionBottles,collectionStops,...details})=>{
      const legacy=collectionStops[0]
      return {id,identification,origin,serviceOrderNumber:serviceOrder?.number,
        details:{...details,laboratory:laboratory.name,pointCode:legacy?.pointCode,location:legacy?.location??details.collectionPoint},
        bottles:legacy?Array.from({length:legacy.bottles},(_,index)=>({number:index+1,location:legacy.location})):undefined,
        containers:collectionBottles.map(bottleLabel)}
    })
  }

  async bottleLabels(laboratoryId:string,refs:BottleReference[]) {
    const rows=await this.db.collectionBottle.findMany({where:{laboratoryId,sample:{active:true},OR:refs},select:bottleLabelSelect})
    return rows.map(bottleLabel)
  }

  async bottleByCode(laboratoryId:string,labelNumber:number) {
    const row=await this.db.collectionBottle.findFirst({where:{laboratoryId,labelNumber,sample:{active:true}},select:bottleLabelSelect})
    return row&&bottleLabel(row)
  }

  async updateBottleLabel(laboratoryId:string,labelNumber:number,metadata:{purpose:string|null;preservation:string|null}) {
    return this.db.$transaction(async db=>{
      const {count}=await db.collectionBottle.updateMany({where:{laboratoryId,labelNumber,sample:{active:true}},data:metadata})
      if(!count)return null
      const row=await db.collectionBottle.findFirstOrThrow({where:{laboratoryId,labelNumber},select:bottleLabelSelect})
      return bottleLabel(row)
    })
  }

  createSample(laboratoryId: string, data: CreateSampleData) {
    if (!('serviceOrderId' in data))
      return this.db.sample.create({ data: { ...data, laboratoryId } })

    return this.db.$transaction(async (tx) => {
      const [order] = await tx.$queryRaw<{ sampleOrigin: string | null; operationalClosedAt: Date | null }[]>`
        SELECT "sampleOrigin", "operationalClosedAt" FROM "ServiceOrder"
        WHERE "laboratoryId"=${laboratoryId}::uuid AND id=${data.serviceOrderId}::uuid FOR UPDATE`
      if (order?.operationalClosedAt) throw new AppError(409, 'ORDER_ALREADY_CLOSED')
      if (!order) return null
      const origin = order.sampleOrigin === 'OWN_COLLECTION' ? 'Coleta própria'
        : order.sampleOrigin === 'EXTERNAL_DELIVERY' ? 'Entrega externa' : 'Não informado'
      return tx.sample.create({
        data: { ...data, laboratoryId, origin, status: 'Aguardando recebimento' },
      })
    })
  }

  async updateSample(
    laboratoryId: string,
    id: string,
    data: Partial<SampleData> & { active?: boolean },
  ) {
    if (data.identification !== undefined || data.collectedAt !== undefined) {
      const protectedSample = await this.db.sample.findFirst({
        where: { laboratoryId, id, collectionBottles: { some: {} } },
        select: { identification: true, collectedAt: true },
      })
      if (protectedSample && (
        (data.identification !== undefined && data.identification !== protectedSample.identification) ||
        (data.collectedAt !== undefined && data.collectedAt.getTime() !== protectedSample.collectedAt?.getTime())
      )) throw new AppError(409, 'FIELD_SAMPLE_IDENTIFICATION_OR_DATE_IMMUTABLE')
    }
    try {
      return await this.db.sample.update({
        where: { laboratoryId_id: { laboratoryId, id }, active: true, collectedAt: { not: null } },
        data,
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025')
        return null
      throw error
    }
  }

  async advanceSample(laboratoryId: string, id: string, change: SampleWorkflow) {
    const target = { laboratoryId, id, active: true, collectedAt: { not: null } }
    if (change.action === 'correct-result') {
      return this.db.$transaction(async tx => {
        const updated = await tx.sample.updateMany({
          where: { ...target, inspectionDecision: { in: ['ACCEPTED', 'ACCEPTED_WITH_RESERVATION'] },
            analysisResult: change.previous },
          data: { analysisResult: change.result },
        })
        if (!updated.count) return false
        await tx.fieldCorrection.create({ data: {
          laboratoryId, targetId: id, kind: 'BENCH', reason: change.reason,
          authorId: change.userId, authorName: change.userName,
          description: JSON.stringify({ previous: change.previous, result: change.result }),
        } })
        return true
      })
    }
    let where: Prisma.SampleWhereInput
    let data: Prisma.SampleUpdateManyMutationInput
    if (change.action === 'receive') {
      return this.db.$transaction(tx => receiveSample(tx, laboratoryId, id, change))
    } else {
      where = {
        ...target,
        inspectionDecision: { in: ['ACCEPTED', 'ACCEPTED_WITH_RESERVATION'] },
        analysisStartedAt: change.action === 'start' ? null : { not: null },
        analysisResult: null,
      }
      data =
        change.action === 'start'
          ? { analysisStartedAt: new Date(), status: 'Em análise' }
          : { analysisResult: change.result, status: 'Concluída' }
    }
    if (change.action === 'result' && change.equipment?.length) {
      const selections = change.equipment
      return this.db.$transaction(async tx => {
        await lockPreparation(tx, laboratoryId)
        const at = new Date()
        const traces = await Promise.all(selections.map(async selection => ({
          ...await equipmentTrace(tx, laboratoryId, { ...selection, at }), analyst: change.analyst,
        })))
        const saved = await tx.sample.updateMany({ where, data: { ...data, analysisEquipment: snapshotJson(traces) } })
        if (!saved.count) return false
        await tx.fieldDeviceEvent.createMany({ data: [...new Set(traces.map(row => row.id))].map(deviceId => ({
          laboratoryId, deviceId, kind: 'BENCH_USE', occurredAt: at,
          record: snapshotJson({ sampleId: id, author: change.analyst }),
        })) })
        return true
      })
    }
    return (await this.db.sample.updateMany({ where, data })).count === 1
  }
}

export async function receiveSample(
  tx: Prisma.TransactionClient, laboratoryId: string, id: string, change: Extract<SampleWorkflow, { action: 'receive' }>,
) {
  const { decision, condition, reason } = change.inspection
  const where = { laboratoryId, id, active: true, collectedAt: { not: null }, inspectionDecision: null }
  const { arrival }=change.inspection
  const bottles=await tx.collectionBottle.findMany({
    where:{laboratoryId,sampleId:id,collected:true},select:{number:true,stop:{select:{
      routeId:true,fieldRecord:true,route:{select:{boxReceipt:true}},
    }}},
  })
  if(!arrival&&bottles.some(row=>row.stop.fieldRecord))
    throw new AppError(409,'FIELD_BOX_RECEIPT_REQUIRED')
  if(arrival){
    const fromRoute=bottles.filter(row=>row.stop.routeId===arrival.routeId)
    const available=new Set(fromRoute.map(row=>row.number))
    if(!fromRoute.length||!fromRoute[0].stop.route.boxReceipt)
      throw new AppError(409,'FIELD_BOX_RECEIPT_REQUIRED')
    if(arrival.receivedBottles.some(number=>!available.has(number))||
      (arrival.receivedBottles.length!==available.size&&(!arrival.discrepancy||decision==='ACCEPTED')))
      throw new AppError(400,'FIELD_RECEIVED_BOTTLES_INVALID')
  }
  const now=new Date()
  const updated=await tx.sample.updateMany({where,data:{
    inspectionDecision:decision,arrivalCondition:condition,inspectionReason:reason??null,
    receivedAt:now,receivedById:change.userId,receivedByName:change.userName,
    status:decision==='REJECTED'?'Rejeitada':'Recebida',receptionData:arrival,
  }})
  if(updated.count!==1)return false
  if(decision!=='REJECTED'){
    await tx.$executeRaw`
      WITH RECURSIVE ancestors AS (
        SELECT p.id,p."recollectionOfId" FROM "Sample" s JOIN "Sample" p
        ON p.id=s."recollectionOfId" AND p."laboratoryId"=s."laboratoryId"
        WHERE s.id=${id}::uuid AND s."laboratoryId"=${laboratoryId}::uuid
        UNION ALL SELECT s.id,s."recollectionOfId" FROM "Sample" s JOIN ancestors a ON s.id=a."recollectionOfId"
        WHERE s."laboratoryId"=${laboratoryId}::uuid
      )
      UPDATE "Sample" SET "recollectionResolvedAt"=${now}
      WHERE "laboratoryId"=${laboratoryId}::uuid AND id IN (SELECT id FROM ancestors)
    `
  }
  return true
}
