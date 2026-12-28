import { createHash } from 'node:crypto'
import { packageSchema, serviceFields } from '../../use-cases/bench/packages.js'
import { soilPrimarySource } from '../../use-cases/bench/soil-source.js'
import type { Prisma } from '@prisma/client'
import { AppError } from '../../domain.js'
import { benchFields, definitionSchema, matrix, type BenchCalculation } from '../../use-cases/bench/calculation.js'
import { orderDraftSource, reportSampleKind } from '../../use-cases/reports/order-draft-source.js'
import { lockBenchSamples } from './lock-bench-samples.js'

export async function benchProjection(db:Prisma.TransactionClient,laboratoryId:string,orderId:string,sampleIds:string[]) {
  const scope=await db.sample.count({where:{laboratoryId,serviceOrderId:orderId,id:{in:sampleIds}}})
  if(scope!==sampleIds.length)throw new AppError(409,'REPORT_BENCH_CHANGED')
  const assays=await db.benchAssay.findMany({where:{laboratoryId,sampleId:{in:sampleIds},sample:{serviceOrderId:orderId}},
    orderBy:{id:'asc'},include:{method:true,package:true,sample:{select:{type:true,active:true,inspectionDecision:true,identification:true}},
      records:{orderBy:{revision:'desc'},take:1}}})
  return assays.map(assay=>{
    const [record]=assay.records
    const pin=(record?.snapshot as BenchCalculation|undefined)?.original?.soilSource
    const definition=definitionSchema.parse(assay.method.definition)
    const pack=assay.package && packageSchema.parse(assay.package.definition)
    const item=pack?.items.find(p=>p.familyId===assay.familyId)
    const resultKeys:Record<string,string>={}
    const available=definition.kind==='SOIL'&&assay.parameterKeys.length?serviceFields(definition):benchFields(definition)
    const missing=(record?.snapshot as BenchCalculation|undefined)?.missing??[]
    const approved=matrix(definition)===reportSampleKind(assay.sample.type)&&record?.stage==='APPROVED'&&(!pin||Boolean(soilPrimarySource(assays,assay.sampleId,pin,true)))&&assay.sample.active&&
      ['ACCEPTED','ACCEPTED_WITH_RESERVATION'].includes(assay.sample.inspectionDecision??'')
    const calculation=approved?record.snapshot as unknown as BenchCalculation:undefined
    return {
      assayId:assay.id,sampleId:assay.sampleId,sampleIdentification:assay.sample.identification,methodId:assay.methodId,methodVersion:assay.method.version,
      revision:assay.revision,approved,resultKeys,methodName:definition.name,
      parameters:item?.parameters.map(p=>({key:p.key,position:p.position,source:p.criterion?.basis?.source||(p.criterion?pack?.source:undefined)})),
      packageId:assay.packageId??undefined, packageVersion:assay.package?.version, packageSource:pack?.source,
      potability:pack?.potability,packageName:pack?.name,position:pack?.items.findIndex(row=>row.familyId===assay.familyId)??0,
      pendingParameters:approved?[]:missing.length?missing.map(key=>benchFields(definition).find(f=>f.key===key)?.label??key):available.filter(field=>
        !assay.parameterKeys.length||assay.parameterKeys.includes(field.key)).map(field=>field.label),
      rows:calculation?.results.flatMap(row=>{
        const input=row.inputKey??row.key
        if(row.display===null||item?.parameters.some(p=>p.key===input&&p.auxiliary))return []
        // A dual-unit conversion remains in the calculation memory. A selected
        // service field must not implicitly add another report line.
        if(item?.methodId&&input!==row.key&&calculation.results.some(r=>r.key===input&&r.inputKey===input))return []
        const scope=definition.kind==='SOIL'||row.group==='SOIL'
        const prefix=scope&&item?.methodId?assay.packageId+'-':''
        const id=row.group==='SOIL'&&!pack?'os-ensaio-solo-'+row.key:'os-ensaio-'+prefix+assay.methodId+'-'+row.key
        // Match derived fertility indicators to the corresponding primary result, not to display text.
        const soilIds=[13,7,36,17,16,19,20,22,21,4,18]
        const key=definition.kind==='SOIL'?'soil-'+soilIds[Number(row.key.slice(5))]:row.key
        const field=definition.kind==='DIRECT'?definition.parameters.find(f=>f.key===input):undefined
        const qualifier=!item?.methodId||field?.expression==='NUMERIC'||field?.expression==='LIMIT'?'':field?.expression??''
        // A procedure identifies the source of a result, not a new analyte.
        // Keep the previous signature only for already stored package definitions.
        const explicit=item?.parameters.some(p=>p.key===input&&p.analyticalMethod)
        const technique=item?.methodId&&!explicit?field?.method?.trim().toLowerCase():undefined
        const signature=technique||qualifier?':'+createHash('sha256').update(JSON.stringify([technique,qualifier])).digest('hex').slice(0,24):''
        resultKeys[id]=assay.sampleId+':'+key+':'+row.unit+signature
        const criteria=!pack&&row.group==='SOIL'?'':row.reference
        const method=!pack&&row.group==='SOIL'&&definition.kind==='DIRECT'
          ? (definition.parameters.find(field=>field.key===row.key||field.label===row.label)?.method||definition.reference)
          :row.method||definition.reference
        return [{
          id,parameter:row.label,unit:row.unit,result:row.display,method,assayDate:row.assayDate??calculation.original.date,
          group:row.group??(definition.kind==='SOIL'?'SOIL' as const:'PHYSICOCHEMICAL' as const),
          ...(row.group&&row.group!=='SOIL'&&{parameterKey:row.key,origin:row.origin,sourceId:row.sourceId,disposition:row.disposition}),
          ...(field?.quantificationLimit && !calculation.original.details?.[input]?.executedMethodId && row.unit===field.unit && {quantificationLimit:field.quantificationLimit}),
          reference:criteria??'',
        }]
      })??[],
    }
  }).sort((a,b)=>a.position-b.position)
}

type DraftRow = { quantificationLimit?:string; id:string; parameter:string; unit:string; method:string; group:string; result?:string; assayDate?:string; parameterKey?:string; origin?:string; sourceId?:string; disposition?:string; reference?:string }
export async function requireCurrentBench(db:Prisma.TransactionClient,lab:string,kind:string,draft:unknown,required:boolean) {
  const source=orderDraftSource(draft)
  if (!source || (kind!=='SOIL'&&kind!=='WATER')) return new Set<string>()
  const snapshot=draft as {sheet?:unknown;sampleCode?:string;waterResults?:DraftRow[];soilParameters?:DraftRow[];
    soilSamples?:{id:string;analyticalCode?:string;results:Record<string,string>}[]}
  const rows=kind==='SOIL'?snapshot.soilParameters:snapshot.waterResults
  if (!source.assays) {
    const linked=(id:string)=>id.startsWith('os-ensaio-')
    if (Object.keys(source.resultChoices??{}).length || rows?.some(row=>linked(row.id)) ||
        snapshot.soilSamples?.some(sample=>Object.keys(sample.results).some(linked))) throw new AppError(409,'REPORT_BENCH_CHANGED')
    if (!required) return new Set<string>()
  }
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

  const candidates=new Map<string,Set<string>>()
  for(const group of groups)for(const row of group.rows){
    const key=group.resultKeys[row.id]
    if(!candidates.has(key))candidates.set(key,new Set())
    candidates.get(key)!.add(group.assayId)
  }
  const choices=source.resultChoices??{}
  for(const [key,options] of candidates){
    if(options.size>1&&!options.has(choices[key]))throw stale()
  }
  for(const [key,assay] of Object.entries(choices)){
    const options=candidates.get(key)
    if(!options||options.size<2||!options.has(assay))throw stale()
  }
  for(const group of groups)group.rows=group.rows.filter(row=>{
    const selected=choices[group.resultKeys[row.id]]
    return !selected||selected===group.assayId
  })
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
        actual.group!==row.group || ((actual.quantificationLimit!==undefined||snapshot.sheet)&&actual.quantificationLimit!==row.quantificationLimit) || (actual.reference??'')!==row.reference ||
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
