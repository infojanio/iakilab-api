import { MethodBench, staleSoilSource, type BenchItem } from '../components/MethodBench'
import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useOutletContext, useParams, useSearchParams } from 'react-router-dom'
import { Heading, usePaths } from '../components/common'
import { OrderReportSamples } from '../components/OrderReportSamples'
import { PigmentAnalysis } from '../components/PigmentAnalysis'
import { SoilAnalysis } from '../components/SoilAnalysis'
import { useAuth } from '../context/AuthContext'
import { orderSampleKind, orderSampleRestriction, type OrderReportKind } from '../services/order-report-draft'
import { ordersService, type ServiceOrderDetail } from '../services/service-orders'
import { reportsService } from '../services/reports'
import { benchMatrixLabels, type BenchSample } from '../services/bench'
import type { OrderDraftSource } from '../types/report-draft'
import type { AnalysisAccess } from './AnalysisWorklists'

const matrices=['WATER','SOIL'] as const

export default function OrderCalculations() {
 const {id}=useParams()
 const {user}=useAuth()
 return id&&<CalculationWorkspace key={JSON.stringify([id,user?.laboratoryId])} id={id} lab={user?.laboratoryId}/>
}

function CalculationWorkspace({id,lab}:{id:string;lab?:string}) {
 const {base}=usePaths()
 const [order,setOrder]=useState<ServiceOrderDetail>()
 const [retry,setRetry]=useState(0)
 const [error,setError]=useState('')
 const [params]=useSearchParams()
 const [chosen,setChosen]=useState<OrderReportKind>()
 const [visited,setVisited]=useState<OrderReportKind[]>([])
 const refresh=()=>setRetry(current=>current+1)
 useEffect(()=>{
  let active=true
  setError('')
  ordersService.detail(id,lab).then(value=>{if(active)setOrder(value)})
   .catch(error=>{if(active)setError(error.message)})
  return ()=>{active=false}
 },[id,lab,retry])

 const sampleId=params.get('amostra')??undefined
 const initialSample=order?.samples.find(sample=>sample.id===sampleId)
 const requested=params.get('matriz')
 const matrix=chosen??(requested==='WATER'||requested==='SOIL'?requested:undefined)
  ??(initialSample&&orderSampleKind(initialSample.type))
  ??matrices.find(kind=>order?.samples.some(sample=>sample.active!==false&&!orderSampleRestriction(sample)&&orderSampleKind(sample.type)===kind))
  ??matrices.find(kind=>order?.samples.some(sample=>sample.active!==false&&orderSampleKind(sample.type)===kind))??'WATER'
 const back=base+'/service-orders/'+id+'#proxima-acao'
 const navigation=<nav className="bench-matrix-nav" aria-label="Matriz da bancada">
  {matrices.map(kind=><button key={kind} type="button" className={kind===matrix?'button primary':'button'}
   aria-pressed={kind===matrix} onClick={()=>{
    if(kind!==matrix){setVisited(current=>[...new Set([...current,matrix,kind])]);setChosen(kind)}
   }}>{benchMatrixLabels[kind]}</button>)}
 </nav>
 return <>
  <Link className="button order-back-button" to={back}><ArrowLeft size={17} aria-hidden="true"/>Voltar à ordem de serviço</Link>
  {error&&<p role="alert" className="error">{error} <button className="button small" onClick={refresh}>Tentar novamente</button></p>}
  {!order&&!error&&<p role="status">Carregando a ordem de serviço…</p>}
  {order&&matrices.filter(kind=>kind===matrix||visited.includes(kind)).map(kind=><div key={kind} hidden={matrix!==kind}>
   <MethodBench orderId={id} lab={lab} matrix={kind} onAssayChanged={refresh}
    originSampleId={params.get('etapa')==='planejar'&&initialSample&&orderSampleKind(initialSample.type)===kind?sampleId:undefined}
    initialStep={params.get('etapa')==='planejar'?0:params.get('etapa')==='laudo'?3:initialSample&&orderSampleKind(initialSample.type)===kind?1:undefined}
    header={<Heading title={'Análise da OS '+order.number}/>} navigation={navigation}
    legacy={<LegacyCalculations order={order} matrix={kind} lab={lab} initialSampleId={sampleId} refresh={refresh}/>}
    report={(samples,items,openSheet)=><ReportPreparation order={order} matrix={kind} lab={lab} samples={samples} items={items} openSheet={openSheet}/>}/>
  </div>)}
 </>
}

function ReportPreparation({order,matrix,lab,samples,items,openSheet}:{
 order:ServiceOrderDetail;matrix:OrderReportKind;lab?:string;samples:BenchSample[];items:BenchItem[];openSheet:(item:BenchItem)=>void
}) {
 const {base}=usePaths()
 const [selection,setSelection]=useState<'bench'|'legacy'>()
 const [sources,setSources]=useState<Record<string,OrderDraftSource|undefined>>({})
 const [loadError,setLoadError]=useState(false)
 const reports=order.reports.filter(report=>report.kind===matrix)
 const draftKey=reports.filter(report=>report.stage!=='ISSUED'&&report.sampleIds?.length).map(report=>report.id).join(',')
 useEffect(()=>{
  if(!draftKey)return
  let active=true
  setLoadError(false)
  Promise.all(draftKey.split(',').map(async id=>[id,(await reportsService.byId(id,lab??'')).draftData?.orderSource] as const))
   .then(results=>{if(active)setSources(Object.fromEntries(results))})
   .catch(()=>{if(active)setLoadError(true)})
  return ()=>{active=false}
 },[draftKey,lab])
 const linked=new Set(order.reports.flatMap(report=>report.sampleIds??[]))
 const available=order.samples.filter(sample=>orderSampleKind(sample.type)===matrix&&!linked.has(sample.id)&&!orderSampleRestriction(sample))
 const manual=base+'/reports/new?'+new URLSearchParams({os:order.id})
 const alerts=items.flatMap(({sample,assay})=>assay.records[0]?.stage==='APPROVED'?
   assay.records[0].snapshot.results.flatMap(row=>row.evaluation&&/^(Divergência|Inconclusivo|Revisar)/.test(row.evaluation)?
    [sample.identification+' · '+row.label+' · '+row.display+' '+row.unit+' · '+row.evaluation]:[]):[])
 const pending=items.filter(({sample,assay})=>available.some(row=>row.id===sample.id)&&(assay.records[0]?.stage!=='APPROVED'||staleSoilSource(assay,items)))
 return <>
  {!!alerts.length&&<details open className="flow-callout"><summary>Conferir antes do laudo · {alerts.length} avaliações com ressalvas</summary>
    <p>A aprovação técnica não indica conformidade normativa.</p>
    <ul>{alerts.map((text,i)=><li key={i}>{text}</li>)}</ul>
  </details>}
  {pending.length>0&&<div className="bench-plan-next"><div>
   <strong>Pendências antes de emitir</strong>
   <p>É possível preparar o rascunho. Aprove as fichas abaixo e aplique os resultados antes de enviar o laudo para revisão.</p>
   <ul>{pending.map(item=>{
    const {sample,assay,method}=item
    const record=assay.records[0]
    const fields=method.fields.filter(field=>!assay.parameterKeys?.length||assay.parameterKeys.includes(field.key))
    const missing=fields.filter(field=>record?.snapshot.missing.includes(field.key)||Boolean(record?.snapshot.errors[field.key]))
    return <li key={assay.id}><strong>{sample.identification}</strong> · {(missing.length?missing:fields).map(field=>field.label).join(', ')}
     {' · '}{record?.stage==='IN_REVIEW'?'Aguardando revisão':record?.stage==='RETURNED'?'Devolvida para correção':'Preencher ou enviar para revisão'}{' '}
     <button className="button small" onClick={()=>openSheet(item)}>Abrir ficha</button></li>
   })}</ul>
  </div></div>}
  <div className="order-row-actions">
   {order.operationalClosedAt?<button className="button primary" disabled={!available.length} onClick={()=>setSelection('bench')}>
    Criar laudo desta matriz
   </button>:<p>Encerre o recebimento da OS para criar o laudo.</p>}
   <Link className="button" to={manual}>Criar laudo manual ou importar PDF</Link>
   {order.operationalClosedAt&&available.some(sample=>sample.approvedCalculation)&&
    <button className="button" onClick={()=>setSelection('legacy')}>Usar fichas da rotina anterior</button>}
  </div>
  {reports.length>0&&<ul className="order-linked-routes">
   {reports.map(report=><li key={report.id}>
    <span>{report.identification}</span>
    <Link className="button" to={base+'/reports/'+report.id+(report.stage==='DRAFT'?'/edit':'')+'?'+new URLSearchParams({os:order.id})}>
     {report.stage==='DRAFT'?'Abrir rascunho':'Abrir laudo'}
    </Link>
   </li>)}
  </ul>}
  {loadError&&<p role="status">Abra o rascunho para conferir as revisões aplicadas.</p>}
  {samples.filter(sample=>['ACCEPTED','ACCEPTED_WITH_RESERVATION'].includes(sample.inspectionDecision??'')).map(sample=>{
   const draft=reports.find(report=>report.stage!=='ISSUED'&&report.sampleIds?.includes(sample.id))
   const source=draft?sources[draft.id]:undefined
   const assays=items.filter(item=>item.sample.id===sample.id)
   return <div className="bench-queue-item" key={sample.id}>
    <strong>{sample.identification}</strong>
    <div>{assays.length?assays.map(({assay,method})=>{
     const pinned=source?.assays?.[assay.id]
     const stale=staleSoilSource(assay,items)
     const approved=assay.records[0]?.stage==='APPROVED'&&!stale
     const previous=assay.records.find(row=>row.revision===pinned?.revision)
     const changed=pinned&&pinned.revision!==assay.revision?assay.records[0]?.snapshot.results.filter(row=>{
      const original=previous?.snapshot.results.find(item=>item.key===row.key)
      return !original||JSON.stringify(original)!==JSON.stringify(row)
     }).map(row=>row.label):undefined
     const status=stale?'Origem alterada · recalcule os indicadores':draft&&!Object.hasOwn(sources,draft.id)?(loadError?'Conferir no rascunho':'Consultando aplicação no rascunho'):
      pinned&&(!approved||pinned.revision!==assay.revision)?'Revisão atualizada · conferir antes de emitir':
      pinned?'Já aplicado':approved?'Aprovado · disponível para aplicar':
      draft?'Pendente · impede a validação do rascunho':'Pendente de aprovação'
     return <p key={assay.id}>{method.definition.name} · v{method.version} <span className="bench-state">{status}</span>
      {!!changed?.length&&<small className="cell-sub">Parâmetros alterados: {changed.join(', ')}</small>}</p>
    }):<p>{available.find(row=>row.id===sample.id)?.approvedCalculation?'Ficha aprovada na rotina anterior':'Sem ensaio por método atribuído'}</p>}</div>
   </div>
  })}
  {selection&&<OrderReportSamples order={order} base={base} matrix={matrix} useCalculations={selection==='legacy'}
   onClose={()=>setSelection(undefined)}/>}
 </>
}

function LegacyCalculations({order,matrix,lab,initialSampleId,refresh}:{
 order:ServiceOrderDetail;matrix:OrderReportKind;lab?:string;initialSampleId?:string;refresh:()=>void
}) {
 const {base}=usePaths()
 const access=useOutletContext<AnalysisAccess>()
 const [batch,setBatch]=useState(false)
 const [sampleId,setSampleId]=useState(initialSampleId)
 const enabled=matrix==='SOIL'?access?.values?.soil:access?.values?.pigments
 const samples=order.samples.filter(sample=>orderSampleKind(sample.type)===matrix&&!orderSampleRestriction(sample)
  &&!sample.benchAssays?.some(assay=>assay.kind===(matrix==='SOIL'?'SOIL':'PIGMENTS')))
 const selected=samples.find(sample=>sample.id===sampleId)
 if(!enabled||!samples.length)return null
 return <details className="bench-legacy" open={Boolean(initialSampleId)||undefined}>
  <summary>Rotinas de cálculo anteriores</summary>
  <label className="field">Amostra<select value={selected?.id??''} onChange={event=>{setBatch(false);setSampleId(event.target.value)}}>
   <option value="">Selecione</option>{samples.map(sample=><option key={sample.id} value={sample.id}>{sample.identification}</option>)}
  </select></label>
  {matrix==='WATER'&&samples.length>1&&<button className="button" onClick={()=>{setSampleId(undefined);setBatch(true)}}>
   Abrir grade da rotina anterior
  </button>}
  {batch&&<PigmentAnalysis orderId={order.id} sampleIds={samples.map(sample=>sample.id)} laboratoryId={lab}
   samplePath={id=>base+'/pigment-analysis/'+id} onApproved={refresh}/>}
  {selected&&(matrix==='SOIL'?<SoilAnalysis key={selected.id} sampleId={selected.id} laboratoryId={lab} orderId={order.id} onChanged={refresh}/>:
   <PigmentAnalysis key={selected.id} sample={selected} onApproved={refresh} laboratoryId={lab}/>)}
 </details>
}
