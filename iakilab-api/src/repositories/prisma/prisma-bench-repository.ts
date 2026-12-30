import {procedure} from '../../use-cases/bench/analytical.js'
import { assess } from '../../use-cases/bench/criteria.js'
import { requiredInputs } from '../../use-cases/bench/soil-planning.js'
import { isPrimary, packageSchema } from '../../use-cases/bench/packages.js'
import { publishPackage, assignPackage } from './bench-packages.js'
import { soilPrimarySource } from '../../use-cases/bench/soil-source.js'
import { benchFieldReadings, benchFieldSource } from './bench-field-readings.js'
import { isDeepStrictEqual } from 'node:util'
import { lockBenchSamples } from './lock-bench-samples.js'
import { benchProjection } from './current-bench.js'
import { randomUUID } from 'node:crypto'
import type { Prisma, PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import { benchFields, definitionSchema, matrix, requireComplete, type BenchCalculation } from '../../use-cases/bench/calculation.js'
import { reportSampleKind } from '../../use-cases/reports/order-draft-source.js'
import type { BenchRepository } from './Iprisma/bench-repository.js'

const accepted = (decision: string | null) => decision === 'ACCEPTED' || decision === 'ACCEPTED_WITH_RESERVATION'
const missing = () => new AppError(404,'RECORD_NOT_FOUND')
const conflict = () => new AppError(409,'BENCH_REVISION_CONFLICT')
const sameForm = (previous:ReturnType<typeof definitionSchema.parse>,next:ReturnType<typeof definitionSchema.parse>) =>
 previous.kind===next.kind&&(previous.kind!=='DIRECT'||next.kind==='DIRECT'&&previous.reportPanel===next.reportPanel)
const latest = { orderBy:{revision:'desc'}, take:1 } as const

export class PrismaBenchRepository implements BenchRepository {
  constructor(private db:PrismaClient) {}

  packages(laboratoryId:string,versions?:'all') {
    return this.db.benchPackage.findMany({where:{laboratoryId},orderBy:{version:'desc'}, distinct:versions==='all'?undefined:['familyId']})
  }
  sheetDrafts(laboratoryId:string,matrix:string,id?:string) {
    return this.db.sheetDraft.findMany({
      where:{laboratoryId,matrix,...(id?{id}:{current:true})},
      orderBy:[{savedAt:'desc'},{revision:'desc'}]
    })
  }

  saveSheet: BenchRepository['saveSheet'] = (laboratoryId,editor,{base,matrix,content}) =>
    this.db.$transaction(async tx=>{
      const id=base?.id ?? randomUUID()
      const where={laboratoryId,id,matrix,current:true,revision:base?.revision}
      const prior=base && await tx.sheetDraft.findFirst({where})
      if(base && (!prior || !(await tx.sheetDraft.updateMany({where,data:{current:false}})).count))
        throw conflict()
      return tx.sheetDraft.create({data:{
        laboratoryId,id,matrix,content,editor,revision:(base?.revision??0)+1,
        author:prior?.author??editor,createdAt:prior?.createdAt
      }})
    })

  publishPackage: BenchRepository['publishPackage'] = (...args) => publishPackage(this.db,...args)
  assignPackage: BenchRepository['assignPackage'] = (...args) => assignPackage(this.db,...args)

  methods(laboratoryId:string) {
    return this.db.benchMethod.findMany({where:{laboratoryId}, include:{_count:{select:{assays:true}}}, orderBy:[{familyId:'asc'},{version:'desc'}]})
  }

  changeMethod: BenchRepository['changeMethod'] = (laboratoryId,authorId,change,evidence,checkDocument) => this.db.$transaction(async db => {
    if (change.action === 'create') {
      const previous = change.previousId && await db.benchMethod.findUnique({where:{laboratoryId_id:{laboratoryId,id:change.previousId}}})
      if (change.previousId && !previous) throw missing()
      if (previous && !sameForm(definitionSchema.parse(previous.definition),change.definition)) throw conflict()
      const familyId = previous ? previous.familyId : randomUUID()
      await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${familyId},0))`
      const newest = await db.benchMethod.findFirst({where:{laboratoryId,familyId},orderBy:{version:'desc'}})
      if (previous && (newest?.id !== previous.id || !['APPROVED','ARCHIVED'].includes(previous.stage))) throw conflict()
      return db.benchMethod.create({data:{laboratoryId,authorId,familyId,version:(newest?.version ?? 0)+1,
        reason:change.reason,definition:change.definition}})
    }
    const {id,revision}=change
    const current=await db.benchMethod.findUnique({where:{laboratoryId_id:{laboratoryId,id}}})
    if (!current) throw missing()
    if (current.revision !== revision) throw conflict()
    const data: Prisma.BenchMethodUpdateManyMutationInput = {revision:{increment:1}}
    if (change.action === 'configure' && current.stage === 'DRAFT') {
      if (!sameForm(definitionSchema.parse(current.definition),change.definition)) throw conflict()
      Object.assign(data,{definition:change.definition,reason:change.reason,authorId})
    } else if (change.action === 'submit-document' && current.stage === 'DRAFT') {
      if (!checkDocument) throw conflict()
      checkDocument(current)
      Object.assign(data,{stage:'REVIEW',evidence:{kind:'DOCUMENT',actorId:authorId,
        recordedAt:new Date().toISOString(),sourceRevision:revision,definition:current.definition}})
    } else if (change.action === 'submit' && current.stage === 'DRAFT') {
      Object.assign(data,{stage:'REVIEW',evidence:{calculation:evidence(current,change.readings,change.expected),
        expected:change.expected,actorId:authorId,recordedAt:new Date().toISOString()}})
    } else if (change.action === 'approve' && current.stage === 'REVIEW') {
      Object.assign(data,{stage:'APPROVED',approvedBy:authorId,approvedAt:new Date()})
    } else if (change.action === 'archive' && current.stage === 'APPROVED') {
      Object.assign(data,{stage:'ARCHIVED',archivedBy:authorId,archivedAt:new Date()})
    } else throw conflict()
    const result=await db.benchMethod.updateMany({where:{laboratoryId,id,revision},data})
    if (!result.count) throw conflict()
    return db.benchMethod.findUniqueOrThrow({where:{laboratoryId_id:{laboratoryId,id}}})
  })

  async workspace(laboratoryId:string, orderId:string) {
    const order=await this.db.serviceOrder.findUnique({where:{laboratoryId_id:{laboratoryId,id:orderId}},select:{
      id:true,number:true,contractedPackage:true,samples:{where:{active:true},orderBy:{identification:'asc'},select:{
        id:true,identification:true,type:true,depth:true,inspectionDecision:true,inspectionReason:true,
        collectionBottles:benchFieldSource,benchAssays:{orderBy:{assignedAt:'asc'},include:{stockMovements:{select:{quantity:true,actorName:true,assayRevision:true,lot:{select:{code:true,item:{select:{unit:true,name:true}}}}}},method:true,package:{select:{definition:true,version:true}},records:{orderBy:{revision:'desc'}}}},
      }},
    }})
    if (!order) throw missing()
    const devices=await this.db.fieldDevice.findMany({where:{laboratoryId,active:true},select:{
      id:true,code:true,name:true,parameters:{select:{parameter:true}},events:{orderBy:{occurredAt:'desc'},take:4,select:{kind:true,occurredAt:true}}
    }})
    return {...order,devices,samples:order.samples.map(({collectionBottles,...sample})=>({
      ...sample,fieldReadings:benchFieldReadings(sample.id,collectionBottles),
    }))}
  }

  projection(lab:string,orderId:string,sampleIds:string[]) {
    return benchProjection(this.db,lab,orderId,sampleIds)
  }

  assign: BenchRepository['assign'] = (laboratoryId,assignedBy,orderId,sampleIds,methodId,selection) => this.db.$transaction(async db => {
    const ids=[...new Set(typeof sampleIds==='string'?[sampleIds]:sampleIds)].sort()
    await lockBenchSamples(db,laboratoryId,ids)
    await db.$queryRaw`SELECT id FROM "BenchMethod" WHERE "laboratoryId"=${laboratoryId}::uuid AND id=${methodId}::uuid FOR UPDATE`
    const samples=await db.sample.findMany({where:{laboratoryId,id:{in:ids},serviceOrderId:orderId,active:true}})
    const method=await db.benchMethod.findUnique({where:{laboratoryId_id:{laboratoryId,id:methodId}}})
    if (samples.length!==ids.length || !method) throw missing()
    const definition=definitionSchema.parse(method.definition)
    const panel=definition.kind==='DIRECT'&&Boolean(definition.reportPanel)
    const parameterKeys=definition.kind==='DIRECT'&&panel?definition.parameters.filter(field=>selection?selection.includes(field.key):field.required).map(field=>field.key):[]
    if (selection&&(!panel||selection.length!==parameterKeys.length)||panel&&!parameterKeys.length) throw new AppError(422,'BENCH_ASSIGNMENT')
    const assignments=[]
    for (const sample of samples) {
      const key={laboratoryId,sampleId:sample.id,familyId:method.familyId}
      const current=await db.benchAssay.findUnique({where:{laboratoryId_sampleId_familyId:key}})
      if(current?.methodId===methodId&&isDeepStrictEqual(current.parameterKeys,parameterKeys)){assignments.push(current);continue}
      if(current) throw conflict()
      if (method.stage!=='APPROVED'||reportSampleKind(sample.type)!==matrix(definition)||sample.inspectionDecision==='REJECTED'||
        panel&&!accepted(sample.inspectionDecision)) throw new AppError(422,'BENCH_ASSIGNMENT')
      assignments.push(await db.benchAssay.create({data:{...key,assignedBy,methodId,parameterKeys}}))
    }
    return selection?assignments:assignments[0]
  })

  batch: BenchRepository['batch'] = (laboratoryId,actorId,orderId,rows,save,calculate) => this.db.$transaction(async db => {
    if (save) await lockBenchSamples(db,laboratoryId,rows.map(row=>row.sampleId))
    const assays=await db.benchAssay.findMany({
      where:{laboratoryId,id:{in:rows.map(row=>row.assayId)},sample:{serviceOrderId:orderId,active:true}},
      include:{method:true,package:true,sample:{select:{type:true,inspectionDecision:true,collectionBottles:benchFieldSource}},records:latest},
    })
    if (assays.length !== rows.length || new Set(assays.map(row=>row.methodId)).size !== 1) throw new AppError(422,'BENCH_BATCH_METHOD')
    const sourceIds=rows.flatMap(row=>row.readings.soilSource?[row.readings.soilSource.assayId]:[])
    const origins=sourceIds.length?await db.benchAssay.findMany({where:{laboratoryId,id:{in:sourceIds},sample:{serviceOrderId:orderId}},
      include:{method:true,records:latest}}):[]
    const alternatives=rows.flatMap(r=>Object.values(r.readings.details??{}).flatMap(d=>d.executedMethodId?[d.executedMethodId]:[]))
    const executed=alternatives.length?await db.benchMethod.findMany({where:{laboratoryId,id:{in:alternatives},stage:'APPROVED'}}):[]
    const deviceIds=rows.flatMap(r=>Object.values(r.readings.details??{}).flatMap(d=>d.deviceId?[d.deviceId]:[]))
    const devices=deviceIds.length?await db.fieldDevice.findMany({where:{laboratoryId,active:true,id:{in:deviceIds}},include:{parameters:true}}):[]
    const outcomes=rows.map(row=>{
      const assay=assays.find(item=>item.id===row.assayId)!
      if (assay.sampleId!==row.sampleId) throw missing()
      if (assay.revision!==row.revision || assay.records[0]?.stage==='IN_REVIEW') throw conflict()
      if (!accepted(assay.sample.inspectionDecision)) throw new AppError(422,'BENCH_INSPECTION')
      const pin=row.readings.soilSource
      const pack=assay.package&&packageSchema.parse(assay.package.definition)
      const definition=definitionSchema.parse(assay.method.definition)
      const linked=definition.kind==='SOIL'&&assay.parameterKeys.length&&pack?.items.some(isPrimary)
      if(linked&&!pin)throw new AppError(422,'BENCH_INPUT_MISSING')
      let readings=row.readings
      if(pin) {
        const method=definition
        const origin=soilPrimarySource(origins,assay.sampleId,pin,Boolean(linked))
        if(method.kind!=='SOIL'||!origin) throw new AppError(409,'BENCH_SOIL_SOURCE_CHANGED')
        const inputs=requiredInputs(assay.parameterKeys,method.sodium)
        if([...inputs].some(key=>!origin.cells[key]))throw new AppError(422,'BENCH_INPUT_MISSING')
        readings={...readings,cells:Object.fromEntries(Object.entries(origin.cells).filter(([key])=>
          inputs.size?inputs.has(key):method.sodium||key!=='soil3'))}
      }
      if(matrix(definition)!==reportSampleKind(assay.sample.type))throw new AppError(422,'BENCH_ASSIGNMENT')
      const calculation=calculate(assay.method,readings,assay.parameterKeys)
      if(pack){
        const item=pack.items.find(item=>item.familyId===assay.familyId)
        if(!item||pack.matrix!==matrix(definition))throw new AppError(422,'BENCH_PACKAGE_INVALID')
        const position=(key:string)=>assay.parameterKeys.indexOf(key)
        calculation.results.sort((a,b)=>position(a.inputKey??a.key)-position(b.inputKey??b.key))
        for(const row of calculation.results){
          const parameter=item.parameters.find(p=>p.key===row.key&&p.unit===row.unit)
          const planned=item.parameters.find(p=>p.key===(row.inputKey??row.key))
          const detail=readings.details?.[row.inputKey??row.key]
          if(planned?.analyticalMethod){
            let code:string|undefined=planned.analyticalMethod
            if(detail?.executedMethodId){
              const alternate=executed.find(m=>m.id===detail.executedMethodId)
              const d=alternate&&definitionSchema.parse(alternate.definition)
              code=d&&matrix(d)===pack.matrix&&detail.changeReason&&alternate?.id!==assay.methodId?procedure(d,planned):undefined
              if(code)calculation.alerts.push(row.label+' · '+planned.analyticalMethod+' → '+code+' · v'+alternate!.version+' · '+detail.changeReason)
            }
            if(!code||detail?.method&&code!==detail.method)
              calculation.errors[planned.key]='Confira o método aprovado, a versão e o motivo da alteração.'
            row.method=code
          }
          const vmp=parameter?.reference
          const evaluation=parameter?.criterion?assess(parameter.criterion,row.display && !/[<>≤≥]/.test(row.display)?row.raw??row.display:row.display,{
            origin:pack.origin,environment:readings.environment,
            ph:!calculation.errors.ph && calculation.results.some(result=>result.key==='ph'&&result.display!=null)
              ? readings.cells.ph : undefined
          }):undefined
          if(evaluation)row.evaluation=evaluation
          if(evaluation)calculation.alerts.push(row.label+' · '+evaluation)
          const b=parameter?.criterion?.basis
          const refs=b?[b.source,b.edition,b.condition,b.expression]:parameter?.reference==='Sem comparação aplicável'?[]:[pack.source]
          row.reference=[vmp,evaluation,...refs,pack.validFrom&&'Desde '+pack.validFrom,pack.validUntil&&'Até '+pack.validUntil]
            .filter(Boolean).join(' · ')
          row.method ||= definition.reference
        }
      }
      if(pin&&origins.find(row=>row.id===pin.assayId)?.records[0]?.stage!=='APPROVED')
        calculation.alerts.push('A ficha primária vinculada precisa ser aprovada antes da revisão dos indicadores.')
      const fieldReadings=benchFieldReadings(row.sampleId,assay.sample.collectionBottles)
      for(const [key,detail] of Object.entries(row.readings.details??{})) {
        if(detail.deviceId){
          const device=devices.find(d=>d.id===detail.deviceId)
          const field=benchFields(definition).find(f=>f.key===key)
          if(!device||!field||device.parameters.length&&!device.parameters.some(p=>[key,field.label].includes(p.parameter)))
            calculation.errors[key]='Confira o equipamento ativo e o parâmetro autorizado.'
          else calculation.alerts.push(field.label+' · equipamento '+device.code+' · '+device.name)
        }
        if(detail.batchCode)calculation.alerts.push(key+' · lote analítico '+detail.batchCode)
        if(detail.origin!=='FIELD')continue
        const field=fieldReadings.find(source=>source.id===detail.sourceId&&source.key===key)
        if(!field||field.value!==row.readings.cells[key]||field.unit!==detail.unit||field.date!==detail.date)
          calculation.errors[key]='Selecione novamente a medição de campo registrada ou informe outra origem'
      }
      return {...row,readings,calculation}
    })
    const saved=save && outcomes.every(row=>!Object.keys(row.calculation.errors).length)
    if (saved) for (const row of outcomes) {
      const previous=assays.find(assay=>assay.id===row.assayId)?.records[0]?.snapshot as unknown as BenchCalculation|undefined
      if (previous && isDeepStrictEqual(previous.original,row.readings)) continue
      await db.benchAssay.update({where:{laboratoryId,id:row.assayId},data:{revision:{increment:1}}})
      await db.benchRecord.create({data:{laboratoryId,assayId:row.assayId,revision:row.revision+1,
        stage:'DRAFT',actorId,snapshot:row.calculation}})
    }
    return {saved,rows:outcomes}
  })

  review: BenchRepository['review'] = (laboratoryId,actorId,orderId,id,revision,action,note) => this.db.$transaction(async db=>{
    const previous=await db.benchAssay.findFirst({where:{laboratoryId,id,sample:{serviceOrderId:orderId,active:true}},select:{sampleId:true}})
    if (!previous) throw missing()
    await lockBenchSamples(db,laboratoryId,[previous.sampleId])
    return this.transition(db,laboratoryId,actorId,orderId,id,revision,action,note)
  })

  submitBatch: BenchRepository['submitBatch'] = (laboratoryId,actorId,orderId,methodId,rows,note) =>
    this.db.$transaction(async db=>{
      await lockBenchSamples(db,laboratoryId,rows.map(row=>row.sampleId))
      const assays=await db.benchAssay.findMany({
        where:{laboratoryId,methodId,id:{in:rows.map(row=>row.assayId)},sample:{active:true,serviceOrderId:orderId}},
        select:{id:true,sampleId:true},
      })
      if(assays.length!==rows.length||rows.some(row=>!assays.some(a=>a.id===row.assayId&&a.sampleId===row.sampleId)))
        throw new AppError(422,'BENCH_BATCH_METHOD')
      for(const row of rows){
        await this.transition(db,laboratoryId,actorId,orderId,row.assayId,row.revision,'submit',note)
      }
      return {submitted:rows.length}
    },{timeout:15000})

  // Caller locks all affected samples in deterministic order before checking revisions.
  private async transition(db:Prisma.TransactionClient,laboratoryId:string,actorId:string,orderId:string,
    id:string,revision:number,action:'submit'|'approve'|'return',note?:string){
    const assay=await db.benchAssay.findFirst({where:{laboratoryId,id,sample:{serviceOrderId:orderId,active:true}},
      include:{method:true,sample:{select:{type:true,inspectionDecision:true}},records:latest}})
    if (!assay || !accepted(assay.sample.inspectionDecision)) throw new AppError(422,'BENCH_INSPECTION')
    if(matrix(definitionSchema.parse(assay.method.definition))!==reportSampleKind(assay.sample.type))throw new AppError(422,'BENCH_ASSIGNMENT')
    const [record]=assay.records
    if (!record || assay.revision!==revision) throw conflict()
    if (action==='submit' ? !['DRAFT','RETURNED'].includes(record.stage) : record.stage!=='IN_REVIEW') throw conflict()
    if (action!=='return') {
      const snapshot=record.snapshot as unknown as BenchCalculation
      const pin=snapshot.original.soilSource
      if(pin){
        const origins=await db.benchAssay.findMany({where:{laboratoryId,sampleId:assay.sampleId,id:pin.assayId},
          include:{method:true,records:latest}})
        if(!soilPrimarySource(origins,assay.sampleId,pin,true))throw new AppError(409,'BENCH_SOIL_SOURCE_CHANGED')
      }
      requireComplete(snapshot)
    }
    await db.benchAssay.update({where:{laboratoryId,id},data:{revision:{increment:1}}})
    return db.benchRecord.create({data:{laboratoryId,assayId:id,revision:revision+1,actorId,note,
      stage:action==='submit'?'IN_REVIEW':action==='return'?'RETURNED':'APPROVED',snapshot:record.snapshot as Prisma.InputJsonValue}})
  }
}
