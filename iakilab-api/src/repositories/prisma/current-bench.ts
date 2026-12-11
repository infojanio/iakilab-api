import { soilPrimarySource } from '../../use-cases/bench/soil-source.js'
import type { Prisma } from '@prisma/client'
import { AppError } from '../../domain.js'
import { benchFields, definitionSchema, type BenchCalculation } from '../../use-cases/bench/calculation.js'
import { orderDraftSource } from '../../use-cases/reports/order-draft-source.js'
import { lockBenchSamples } from './lock-bench-samples.js'

export async function benchProjection(db:Prisma.TransactionClient,laboratoryId:string,orderId:string,sampleIds:string[]) {
  const assays=await db.benchAssay.findMany({where:{laboratoryId,sampleId:{in:sampleIds},sample:{serviceOrderId:orderId}},
    orderBy:{id:'asc'},include:{method:true,sample:{select:{active:true,inspectionDecision:true,identification:true}},
      records:{orderBy:{revision:'desc'},take:1}}})
  return assays.map(assay=>{
    const [record]=assay.records
    const pin=(record?.snapshot as BenchCalculation|undefined)?.original?.soilSource
    const approved=record?.stage==='APPROVED'&&(!pin||Boolean(soilPrimarySource(assays,assay.sampleId,pin,true)))&&assay.sample.active&&
      ['ACCEPTED','ACCEPTED_WITH_RESERVATION'].includes(assay.sample.inspectionDecision??'')
    const definition=definitionSchema.parse(assay.method.definition)
    const calculation=approved?record.snapshot as unknown as BenchCalculation:undefined
    return {
      assayId:assay.id,sampleId:assay.sampleId,sampleIdentification:assay.sample.identification,methodId:assay.methodId,methodVersion:assay.method.version,
      revision:assay.revision,approved,
      pendingParameters:approved?[]:benchFields(definition).filter(field=>
        !assay.parameterKeys.length||assay.parameterKeys.includes(field.key)).map(field=>field.label),
      rows:calculation?.results.flatMap(row=>row.display===null?[]:[{
        id:row.group==='SOIL'?'os-ensaio-solo-'+row.key:'os-ensaio-'+assay.methodId+'-'+row.key,parameter:row.label,unit:row.unit,
        result:row.display,method:row.group==='SOIL'&&definition.kind==='DIRECT'?(definition.parameters.find(field=>field.key===row.key||field.label===row.label)?.method||definition.reference):row.method??definition.reference,assayDate:row.assayDate??calculation.original.date,
        group:row.group??(definition.kind==='SOIL'?'SOIL':'PHYSICOCHEMICAL'),
        ...(row.group&&row.group!=='SOIL'&&{parameterKey:row.key,reference:row.reference??'',origin:row.origin,sourceId:row.sourceId,disposition:row.disposition}),
      }])??[],
    }
  })
}

type DraftRow = { id:string; parameter:string; unit:string; method:string; group:string; result?:string; assayDate?:string; parameterKey?:string; origin?:string; sourceId?:string; disposition?:string; reference?:string }
export async function requireCurrentBench(db:Prisma.TransactionClient,lab:string,kind:string,draft:unknown,required:boolean) {
  const source=orderDraftSource(draft)
  if (!source || (kind!=='SOIL'&&kind!=='WATER')) return new Set<string>()
  if (!required&&!source.assays) return new Set<string>()
  await lockBenchSamples(db,lab,source.sampleIds)
  const groups=await benchProjection(db,lab,source.orderId,source.sampleIds)
  const pinned=source.assays??{}
  const ready=new Set<string>()
  const stale=()=>new AppError(409,'REPORT_BENCH_CHANGED')
  if (Object.keys(pinned).length!==groups.length || groups.some(group=>{
    const pin=pinned[group.assayId]
    return !group.approved || !pin || group.revision!==pin.revision || group.sampleId!==pin.sampleId ||
      group.methodId!==pin.methodId || group.methodVersion!==pin.methodVersion
  })) throw stale()

  const snapshot=draft as {sampleCode?:string;waterResults?:DraftRow[];soilParameters?:DraftRow[];
    soilSamples?:{id:string;analyticalCode?:string;results:Record<string,string>}[]}
  const rows=kind==='SOIL'?snapshot.soilParameters:snapshot.waterResults
  const ids=new Set<string>()
  for (const group of groups) {
    const sample=kind==='SOIL'?snapshot.soilSamples?.find(item=>item.id===group.sampleId):undefined
    if ((kind==='SOIL'?sample?.analyticalCode:snapshot.sampleCode)!==group.sampleIdentification) throw stale()
    if (group.rows.length) ready.add(group.sampleId)
    for (const row of group.rows) {
      ids.add(row.id)
      const matches=rows?.filter(item=>item.id===row.id)??[]
      const [actual]=matches
      if (matches.length!==1 || actual.parameter!==row.parameter || actual.unit!==row.unit || actual.method!==row.method ||
        actual.group!==row.group ||
        (row.parameterKey&&(actual.parameterKey!==row.parameterKey||actual.origin!==row.origin||
         actual.sourceId!==row.sourceId||actual.disposition!==row.disposition||actual.reference!==row.reference)) ||
        (kind==='SOIL'?sample?.results[row.id]!==row.result:
          actual.result!==row.result || actual.assayDate!==row.assayDate)) throw stale()
    }
  }
  if (rows?.some(row=>row.id.startsWith('os-ensaio-')&&!ids.has(row.id))) throw stale()
  for (const sample of snapshot.soilSamples??[]) {
    const allowed=new Set(groups.filter(group=>group.sampleId===sample.id).flatMap(group=>group.rows.map(row=>row.id)))
    if (Object.keys(sample.results).some(id=>id.startsWith('os-ensaio-')&&!allowed.has(id))) throw stale()
  }
  return ready
}
