import type { Projection } from './bench'
import { createStructuredDraft, soilCatalog, waterCatalog } from '../data/report-templates'
import type { DraftResult, OrderDraftSource, ParameterDefinition, StructuredReportDraftDTO } from '../types/report-draft'
import { conditionOptions } from './field-operations'
import type { SampleDTO } from '../types/report'
import { clientsService, samplesService } from './resources'
import { ordersService, type OrderSample } from './service-orders'

export type OrderReportKind = 'WATER'|'SOIL'

export function newOrderDraftRequestId() {
 if(crypto.randomUUID)return crypto.randomUUID()
 const bytes=crypto.getRandomValues(new Uint8Array(16))
 bytes[6]=(bytes[6]&15)|64
 bytes[8]=(bytes[8]&63)|128
 const hex=Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('')
 return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-')
}

export function orderSampleKind(type:string):OrderReportKind|undefined {
 const normalized=normalize(type)
 if(/^(agua|water|efluente|efluentes)\b/.test(normalized))return 'WATER'
 if(/^(solo|soil)\b/.test(normalized))return 'SOIL'
}

export function orderSampleRestriction(sample:OrderSample) {
 if(sample.active===false)return 'Amostra arquivada'
 if(!sample.collectedAt || sample.collectionOrigin?.outcome===null||sample.collectionOrigin?.outcome==='NOT_COLLECTED')return 'Coleta pendente'
 if(sample.inspectionDecision==='REJECTED')return 'Rejeitada no recebimento'
 if(!sample.inspectionDecision)return 'Aguardando inspeção de recebimento'
 if(!orderSampleKind(sample.type))return 'Matriz sem modelo estruturado'
 return ''
}

function normalize(value:string) {
 return value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim()
}

function day(value?:string|null) {
 if(!value)return ''
 if(value.length===10||value.endsWith('T00:00:00.000Z'))return value.slice(0,10)
 return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date(value))
}

function time(value?:string|null) {
 return value&&!value.endsWith('T00:00:00.000Z')
  ? new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}).format(new Date(value)): ''
}

function sourceKey(name:string,unit:string) {
 let hash=2166136261
 for(const ch of JSON.stringify([normalize(name),unit])) hash=Math.imul(hash^ch.charCodeAt(0),16777619)
 return 'os-bancada-'+(hash>>>0).toString(36)
}

function benchRows(sample:SampleDTO) {
 const value=sample.analysisResult?.trim()
 if(!value)return [{name:'Registro de bancada',value:'',unit:''}]
 // A bancada grava texto livre. Só separe os resultados quando todas as linhas seguirem o mesmo formato explícito.
 const rows=value.split('\n').filter(line=>line.trim()).map(line=>line.match(/^([^:]{1,200}):\s*([^|]+?)(?:\s*\|\s*([^|]{1,60}))?\s*$/))
 if(rows.length<=100&&rows.every(match=>match&&match[1].trim()&&match[2].trim()))return rows.map(match=>({
  name:match![1].trim(),value:match![2].trim(),unit:match![3]?.trim()??'',
 }))
 return [{name:'Registro de bancada',value,unit:''}]
}

export function isLegacyBenchSummary(row:Pick<DraftResult,'id'|'parameter'>) {
 return row.id.startsWith('os-bancada-')&&normalize(row.parameter)==='registro de bancada'
}

export function isCalculationResult(id:string) {
 return id.startsWith('os-calculo-')
}

export function isSourceResult(id:string) {
 return id.startsWith('os-bancada-') || id.startsWith('os-ensaio-') || isCalculationResult(id)
}

export async function loadOrderDraft(
 orderId:string, sampleIds:string[], kind:OrderReportKind, lab:string, requestId:string=newOrderDraftRequestId(), useCalculations=false,
):Promise<StructuredReportDraftDTO> {
 const order=await ordersService.detail(orderId,lab)
 if(!sampleIds.length||sampleIds.length>100||(kind==='WATER'&&sampleIds.length!==1)||
   sampleIds.some(id=>!order.samples.some(sample=>sample.id===id&&!orderSampleRestriction(sample)&&orderSampleKind(sample.type)===kind)))
  throw new Error('A seleção contém amostras indisponíveis ou de outra matriz.')
 const calculations=order.samples.filter(sample=>sampleIds.includes(sample.id)&&sample.approvedCalculation)
 if(useCalculations&&(!order.operationalClosedAt||calculations.length!==sampleIds.length||
  calculations.some(sample=>sample.approvedCalculation?.kind!==(kind==='SOIL'?'SOIL':'PIGMENTS'))))
  throw new Error('Confira se a OS está encerrada e se todas as amostras selecionadas têm cálculos aprovados e aptos para o laudo.')
 const [samples,client]=await Promise.all([
  Promise.all(sampleIds.map(id=>samplesService.byId(id,lab))),
  order.client?.id?clientsService.byId(order.client.id,lab).catch(()=>undefined):undefined,
 ])
 if(samples.some(sample=>sample.serviceOrderId!==orderId))throw new Error('Uma amostra não está mais vinculada à ordem.')
 const source:OrderDraftSource={orderId,requestId,sampleIds,bench:Object.fromEntries(samples.map(sample=>[sample.id,sample.analysisResult??'']))}
 if(useCalculations)source.calculations=Object.fromEntries(calculations.map(sample=>[sample.id,sample.approvedCalculation!.version]))
 const sample=samples[0]
 const visit=sample.fieldVisits?.[0]
 const point=order.samples.find(row=>row.id===sample.id)?.collectionOrigin
 const draft:StructuredReportDraftDTO={
  ...createStructuredDraft(kind),
  orderSource:source,
  orderReference:order.number,
  customerName:order.internalUnit||order.client?.name||'',
  document:client?.document??'',address:client?.address??'',phone:client?.phone??'',email:client?.email??'',
  entryDate:samples.every(row=>day(row.receivedAt)===day(sample.receivedAt))?day(sample.receivedAt):'',
  receiptRemarks:samples.filter(row=>row.inspectionDecision==='ACCEPTED_WITH_RESERVATION')
   .map(row=>row.identification+': '+(row.inspectionReason||'Aceita com ressalva')).join('\n'),
 }
 if(kind==='WATER') {
  draft.sampleCode=sample.identification
  draft.sampleOriginalIdentification=sample.externalIdentification??''
  draft.sampleType=sample.type
  draft.sampleOrigin=sample.collectionPoint||visit?.location||point?.location||sample.origin||''
  draft.sampleLocality=visit?.locality||point?.locality||''
  draft.sampleMunicipality=''
  draft.collectionDate=day(sample.collectedAt)
  draft.collectionTime=time(visit?.collectedAt??sample.collectedAt)
  draft.arrivalTime=time(sample.receivedAt)
  draft.collectionAgent=visit?.fieldRecord?.collectorName??''
  const rain=visit?.fieldRecord?.rainToday
  draft.rainCondition=rain?conditionOptions[rain as keyof typeof conditionOptions]??'':''
  draft.fieldResults=(sample.fieldVisits??[]).flatMap((field,visitIndex)=>
   (field.fieldRecord?.measurements??[]).flatMap((row,index)=>
    !row.sampleId||row.sampleId===sample.id?[{
     id:`campo-${visitIndex}-${index}`,parameter:row.parameter,unit:row.unit??'',result:row.notApplicable?'Não se aplica':row.value??'',
     assayDate:day(row.measuredAt),method:'',reference:'',group:'PHYSICOCHEMICAL' as const,
    }]:[]))
  const occurrences=new Map<string,number>()
  draft.waterResults=benchRows(sample).filter(row=>row.name!=='Registro de bancada').map(({name,value,unit})=>{
   const key=sourceKey(name,unit)
   const index=occurrences.get(key)??0
   occurrences.set(key,index+1)
   const definition=waterCatalog.find(row=>normalize(row.parameter)===normalize(name))
   return {id:key+'-'+index,parameter:name,result:value,unit,method:'',reference:'',assayDate:'',
    group:definition?.group??'PHYSICOCHEMICAL'}
  })
 }else{
  const parameters=new Map<string,ParameterDefinition>()
  draft.property=samples.every(row=>row.property===sample.property)?sample.property??'':''
  draft.soilSamples=samples.map(row=>{
   const results:Record<string,string>={}
   const occurrences=new Map<string,number>()
   for(const {name,value,unit} of benchRows(row)){
    const key=sourceKey(name,unit)
    const index=occurrences.get(key)??0
    const id=key+'-'+index
    occurrences.set(key,index+1)
    parameters.set(id,{id,parameter:name,unit,method:'',reference:'',group:'SOIL'})
    results[id]=value
   }
   return {id:row.id,analyticalCode:row.identification,identification:row.plot||row.externalIdentification||row.identification,
    originalIdentification:row.externalIdentification??'',property:row.property??'',depth:row.depth??'',receivedDate:day(row.receivedAt),results}
  })
  if(parameters.size>(useCalculations?285:300)) {
   const id=sourceKey('Registro de bancada','')+'-0'
   draft.soilParameters=[{id,parameter:'Registro de bancada',unit:'',method:'',reference:'',group:'SOIL'}]
   draft.soilSamples=draft.soilSamples.map(row=>({...row,results:{[id]:source.bench[row.id]}}))
  }else draft.soilParameters=[...parameters.values()]
 }
 if(useCalculations) {
  if(kind==='WATER') {
   const calculation=calculations[0].approvedCalculation!
   const official: DraftResult[]=calculation.rows.map(row=>({
    ...row, method:calculation.method, reference:'', group:'PHYSICOCHEMICAL', assayDate:'',
   }))
   const names=new Set(official.map(row=>normalize(row.parameter)))
   const bench=draft.waterResults.filter(row=>row.result.trim()&&!names.has(normalize(row.parameter)))
   draft.waterResults=[...official,...bench.slice(0,298)]
  } else {
   const official=new Map<string,ParameterDefinition>()
   draft.soilSamples=draft.soilSamples.map(row=>{
    const calculation=calculations.find(sample=>sample.id===row.id)!.approvedCalculation!
    const results={...row.results}
    for(const item of calculation.rows) {
     const {result,...parameter}=item
     official.set(item.id,{...parameter,method:calculation.method,reference:'',group:'SOIL'})
     results[item.id]=result
    }
    return {...row,results}
   })
   const names=new Set([...official.values()].map(row=>normalize(row.parameter)))
   const duplicates=new Set(draft.soilParameters.filter(row=>names.has(normalize(row.parameter))).map(row=>row.id))
   draft.soilParameters=[...official.values(),...draft.soilParameters.filter(row=>!duplicates.has(row.id)&&
    draft.soilSamples.some(sample=>sample.results[row.id]?.trim()))]
   const kept=new Set(draft.soilParameters.map(row=>row.id))
   draft.soilSamples=draft.soilSamples.map(row=>({...row,results:Object.fromEntries(
    Object.entries(row.results).filter(([id])=>kept.has(id)),
   )}))
  }
 }
 return draft
}

export function refreshOrderDraft(data:StructuredReportDraftDTO,fresh:StructuredReportDraftDTO):StructuredReportDraftDTO {
 const orderSource=fresh.orderSource&&{
  ...fresh.orderSource,
  ...(data.orderSource?.soilAnalysisRequired&&{soilAnalysisRequired:true as const}),
  ...(data.orderSource?.resultChoices&&{resultChoices:data.orderSource.resultChoices}),
  ...(data.orderSource?.assays&&{assays:data.orderSource.assays}),
 }
 const next={...data,orderSource,receiptRemarks:fresh.receiptRemarks,fieldResults:fresh.fieldResults}
 if(data.reportKind==='WATER') {
  next.waterResults=[...fresh.waterResults.map(row=>{
   const byName=data.waterResults.filter(item=>isSourceResult(item.id)&&normalize(item.parameter)===normalize(row.parameter))
   const previous=data.waterResults.find(item=>item.id===row.id)??(byName.length===1?byName[0]:undefined)
   return previous?{...row,method:isCalculationResult(row.id)?row.method:previous.method,reference:previous.reference,assayDate:previous.assayDate}:row
  }),...data.waterResults.filter(row=>(!isSourceResult(row.id)||row.id.startsWith('os-ensaio-')))]
 }else{
  next.soilParameters=[...fresh.soilParameters,...data.soilParameters.filter(row=>(!isSourceResult(row.id)||row.id.startsWith('os-ensaio-')))]
  next.soilSamples=data.soilSamples.map(sample=>({...sample,results:{
   ...Object.fromEntries(Object.entries(sample.results).filter(([id])=>(!isSourceResult(id)||id.startsWith('os-ensaio-')))),
   ...fresh.soilSamples.find(row=>row.id===sample.id)?.results,
  }}))
 }
 return next
}

function soilParameterKey(row: ParameterDefinition) {
 const label=normalize(row.parameter).replace(/\s+/g,'')
 const aliases:Record<string,string> = {
  somadebases:'sb', 'saturacaodebases':'v', 'v%':'v',
  saturacaoporaluminio:'m', 'm%':'m',
 }
 return (aliases[label]??label)+'|'+normalize(row.unit)
}

type DraftDifference={sample:string;parameter:string;unit:string;previous:string;value:string;
 method?:string;reference?:string;assayDate?:string;origin?:DraftResult['origin']}

export function prepareApprovedSoilDraft(current:StructuredReportDraftDTO,fresh:StructuredReportDraftDTO) {
 const next=refreshOrderDraft(current,fresh)
 const approved=next.soilParameters.filter(row=>isCalculationResult(row.id))
 const approvedKeys=new Set(approved.map(soilParameterKey))
 const replaceable=next.soilParameters.filter(row=>!isCalculationResult(row.id)&&!row.id.startsWith('os-ensaio-')&&approvedKeys.has(soilParameterKey(row)))
 const replaceIds=new Set(replaceable.map(row=>row.id))
 const differences:DraftDifference[]=next.soilSamples.flatMap(sample=>{
  const before=current.soilSamples.find(row=>row.id===sample.id)
  return approved.flatMap(parameter=>{
   const value=sample.results[parameter.id]
   if(value===undefined)return []
   const previous=current.soilParameters.filter(row=>soilParameterKey(row)===soilParameterKey(parameter))
    .flatMap(row=>before?.results[row.id]?.trim()?[before.results[row.id]]:[])
   if(previous.length===1&&previous[0]===value)return []
   return [{ sample:sample.analyticalCode, parameter:parameter.parameter, unit:parameter.unit,
    previous:previous.join(' · '), value }]
  })
 })
 const draft={...next,soilParameters:next.soilParameters.filter(row=>!replaceIds.has(row.id)),
  soilSamples:next.soilSamples.map(row=>({...row,results:Object.fromEntries(
   Object.entries(row.results).filter(([id])=>!replaceIds.has(id)),
  )})),
 }
 return {draft,differences}
}

export function missingOrderReportFields(data:StructuredReportDraftDTO) {
 const missing:string[]=[]
 if(!data.municipality.trim())missing.push('Município / UF do atendimento')
 if(data.reportKind==='WATER') {
  if(!data.entryDate)missing.push('Data do recebimento')
  if(!data.collectionDate)missing.push('Data da coleta')
  if(!data.collectionAgent?.trim())missing.push('Responsável pela coleta')
  if(!data.sampleOrigin?.trim())missing.push('Ponto ou origem da amostra')
  if(!data.sampleType?.trim())missing.push('Tipo da amostra')
 }else{
  for(const sample of data.soilSamples){
   if(!data.property.trim()&&!sample.property?.trim())missing.push('Propriedade de '+sample.analyticalCode)
   if(!data.entryDate&&!sample.receivedDate)missing.push('Recebimento de '+sample.analyticalCode)
  }
 }
 return missing
}

export function methodConflicts(groups:Projection[]){
 const sources=new Map<string,{id:string;label:string;sample:string;parameter:string}[]>()
 for(const g of groups)for(const row of g.rows){
  const key=g.resultKeys?.[row.id]
  if(!key)continue
  const label=[g.packageName,g.methodName,'v'+g.methodVersion,row.method,row.result,row.unit,row.reference].filter(Boolean).join(' · ')
  sources.set(key,[...sources.get(key)??[],{id:g.assayId,label,sample:g.sampleIdentification??g.sampleId,parameter:row.parameter}])
 }
 return [...sources].filter(([,options])=>options.length>1)
}

import {withSheet} from './sheet-report'
export function prepareMethodDraft(current:StructuredReportDraftDTO,groups:Projection[],resultChoices:Record<string,string>={}) {
 const source=current.orderSource
 if(!source||!groups.length)throw new Error('Atribua pelo menos um ensaio e aprove a ficha na bancada.')
 if(groups.some(group=>!source.sampleIds.includes(group.sampleId)))throw new Error('A revisão pertence a uma amostra fora deste laudo.')
 const pending=groups.filter(group=>!group.approved)
 if(pending.length)throw new Error('Fichas aguardando aprovação: '+pending.map(group=>
  (group.sampleIdentification??group.sampleId)+' · '+(group.methodName??'Ensaio')+' · '+(group.pendingParameters??[]).join(', ')).join('; '))
 for(const [key,options] of methodConflicts(groups)){
  if(!options.some(o=>o.id===resultChoices[key]))throw new Error('Resultados concorrentes para '+options[0].parameter+' · '+options[0].sample)
 }
 groups=groups.map(g=>({...g,rows:g.rows.filter(row=>{
  const key=g.resultKeys?.[row.id]
  return !key||!resultChoices[key]||resultChoices[key]===g.assayId
 })}))
 const soil=current.reportKind==='SOIL'
 const definitions=soil?current.soilParameters:current.waterResults
 const official=new Map<string,Projection['rows'][number]>()
 const sampleResults=new Map<string,string>()
 for(const group of groups)for(const row of group.rows) {
  const existing=official.get(row.id)
  if(existing&&(existing.parameter!==row.parameter||existing.unit!==row.unit||existing.method!==row.method||existing.reference!==row.reference))
   throw new Error('Apresentações incompatíveis para '+row.parameter+'. Confira as versões das fichas.')
  const sampleKey=group.sampleId+':'+row.id
  if(sampleResults.has(sampleKey)&&sampleResults.get(sampleKey)!==row.result)
   throw new Error('Resultados concorrentes para '+row.parameter+' · '+(group.sampleIdentification??group.sampleId)+'. Confira as fichas aprovadas.')
  official.set(row.id,row)
  sampleResults.set(sampleKey,row.result)
 }
 const key=(row:Pick<ParameterDefinition,'id'|'parameter'|'unit'>)=>{
  const label=normalize(row.parameter)
  if(soil) {
   const id=row.id.replace(/^os-ensaio-solo-/,'')
   if(/^soil-\d+$/.test(id))return id+'|'+normalize(row.unit)
   const byLabel=soilCatalog.find(item=>normalize(item.parameter)===label&&normalize(item.unit)===normalize(row.unit))
   return (byLabel?.id??label)+'|'+normalize(row.unit)
  }
  const aliases:Record<string,string>={'cloro livre':'cloro residual livre','cloro total':'cloro residual total',
   'temperatura':'temperatura da agua','condutividade eletrica':'condutividade'}
  return (aliases[label]??label)+'|'+normalize(row.unit)
 }
 const matchesMethod=(manual:ParameterDefinition)=>[...official.values()].some(row=>
  key(row)===key(manual)&&(!manual.method?.trim()||normalize(manual.method)===normalize(row.method)))
 const replaced=new Map(definitions.filter(row=>!row.id.startsWith('os-ensaio-')&&!isCalculationResult(row.id)&&matchesMethod(row))
  .map(row=>[row.id,key(row)]))
 const applicable=new Map(source.sampleIds.map(id=>[id,new Set(groups.filter(group=>group.sampleId===id).flatMap(group=>group.rows.map(key)))]))
 const differences:DraftDifference[]=groups.flatMap(group=>group.rows.map(row=>{
  const sample=current.soilSamples.find(sample=>sample.id===group.sampleId)
  const previous=definitions.filter(item=>item.id===row.id||(replaced.has(item.id)||item.id.startsWith('os-ensaio-'))&&key(item)===key(row))
   .map(item=>soil?sample?.results[item.id]:(item as DraftResult).result).filter(Boolean).join(' · ')
  return {sample:sample?.analyticalCode||current.sampleCode||group.sampleId,parameter:row.parameter,unit:row.unit,previous,value:row.result,method:[group.packageName,group.methodName,'v'+group.methodVersion,row.method].filter(Boolean).join(' · '),reference:row.reference,assayDate:row.assayDate,origin:row.origin}
 }).filter(row=>!soil||row.previous!==row.value))
 const keep=(id:string)=>!id.startsWith('os-ensaio-')&&!replaced.has(id)
 const orderSource={...source,resultChoices,assays:Object.fromEntries(groups.map(({assayId,sampleId,methodId,methodVersion,revision})=>
  [assayId,{sampleId,methodId,methodVersion,revision}]))}
 const draft:StructuredReportDraftDTO={...current,orderSource}
 if (soil) {
  const ordered=[...official.values()]
  if(!groups.some(g=>g.packageName)&&ordered.some(row=>row.id.startsWith('os-ensaio-solo-'))){
   const indicatorOrder=[13,7,7.1,17,16,19,20,22,21,4,18]
   const ranks=(id:string)=>{
    const primary=/^os-ensaio-solo-soil-(\d+)$/.exec(id)
    const derived=/-index(\d+)$/.exec(id)
    return primary?Number(primary[1]):derived?indicatorOrder[Number(derived[1])]??100:100
   }
   ordered.sort((a,b)=>ranks(a.id)-ranks(b.id))
  }
  draft.soilSamples=current.soilSamples.map(sample=>({...sample,results:{
   ...Object.fromEntries(Object.entries(sample.results).filter(([id])=>
    !id.startsWith('os-ensaio-')&&!current.soilParameters.some(row=>row.id===id&&isLegacyBenchSummary(row))&&!applicable.get(sample.id)?.has(replaced.get(id)??''))),
   ...Object.fromEntries(groups.filter(group=>group.sampleId===sample.id).flatMap(group=>group.rows.map(row=>[row.id,row.result]))),
  }}))
  draft.soilParameters=[...current.soilParameters.filter(row=>!isLegacyBenchSummary(row)&&(keep(row.id)||
   replaced.has(row.id)&&draft.soilSamples.some(sample=>Object.hasOwn(sample.results,row.id)))),
   ...ordered.map(row=>({
    id:row.id,parameter:row.parameter,unit:row.unit,method:row.method,reference:row.reference??'',group:'SOIL' as const,
   }))]
 } else {
  const ranks=new Map(groups.flatMap(g=>g.rows.map(row=>[row.id,g.parameters?.find(p=>p.key===row.parameterKey)?.position??999] as const)))
  draft.waterResults=[...current.waterResults.filter(row=>keep(row.id)&&!isLegacyBenchSummary(row)),...[...official.values()].sort((a,b)=>ranks.get(a.id)!-ranks.get(b.id)!||Number(Boolean(b.parameterKey))-Number(Boolean(a.parameterKey))).map(row=>({
   ...row,reference:row.reference??'',group:row.group==='BACTERIOLOGICAL'?'BACTERIOLOGICAL' as const:'PHYSICOCHEMICAL' as const,
  }))]
 }
 const first=groups[0]
 if(groups.some(g=>g.packageId)){
   const sheet=first.packageId&&first.packageVersion&&first.packageName&&groups.every(g=>g.packageId===first.packageId)?
     {id:first.packageId,version:first.packageVersion,name:first.packageName}:undefined
   const sources=groups.flatMap(g=>g.rows.flatMap(row=>{
     const source=g.parameters?.find(p=>p.key===row.parameterKey)?.source
     return source?[source]:row.reference&&g.packageSource&&row.reference.includes(g.packageSource)?[g.packageSource]:[]
   }))
   return {draft:withSheet(draft,sheet,groups.some(g=>g.potability&&g.rows.length),sources),differences}
 }
 return {draft,differences}
}
