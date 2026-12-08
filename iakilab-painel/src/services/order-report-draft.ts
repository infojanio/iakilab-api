import { createStructuredDraft, waterCatalog } from '../data/report-templates'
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

export function isCalculationResult(id:string) {
 return id.startsWith('os-calculo-')
}

export function isSourceResult(id:string) {
 return id.startsWith('os-bancada-') || isCalculationResult(id)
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
  draft.sampleMunicipality=visit?.locality||point?.locality||''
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
  draft.waterResults=benchRows(sample).map(({name,value,unit})=>{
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
   draft.waterResults=[...official,...(bench.length>298?[{
    ...bench[0],id:sourceKey('Registro de bancada','')+'-0',parameter:'Registro de bancada',
    result:source.bench[sample.id],unit:'',group:'PHYSICOCHEMICAL' as const,
   }]:bench)]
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
 const next={...data,orderSource:fresh.orderSource,receiptRemarks:fresh.receiptRemarks,fieldResults:fresh.fieldResults}
 if(data.reportKind==='WATER') {
  next.waterResults=[...fresh.waterResults.map(row=>{
   const byName=data.waterResults.filter(item=>isSourceResult(item.id)&&normalize(item.parameter)===normalize(row.parameter))
   const previous=data.waterResults.find(item=>item.id===row.id)??(byName.length===1?byName[0]:undefined)
   return previous?{...row,method:isCalculationResult(row.id)?row.method:previous.method,reference:previous.reference,assayDate:previous.assayDate}:row
  }),...data.waterResults.filter(row=>!isSourceResult(row.id))]
 }else{
  next.soilParameters=[...fresh.soilParameters,...data.soilParameters.filter(row=>!isSourceResult(row.id))]
  next.soilSamples=data.soilSamples.map(sample=>({...sample,results:{
   ...Object.fromEntries(Object.entries(sample.results).filter(([id])=>!isSourceResult(id))),
   ...fresh.soilSamples.find(row=>row.id===sample.id)?.results,
  }}))
 }
 return next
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
