import { benchMatrixLabels } from '../services/bench'
import { OfficialOrderPdfs } from './OfficialOrderPdfs'
import { OrderFieldBatch, type OrderFieldPoint } from './OrderFieldBatch'
import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { date } from '../data/demo'
import { FieldPlanner, RoutePointExecution } from '../pages/CollectionRoutes'
import { ApiError } from '../services/api'
import { collectionRoutesService, outcomeLabels, type Route } from '../services/collection-routes'
import { fieldOperations, type FieldProfile } from '../services/field-operations'
import { soilAnalysisStages } from '../services/soil-analysis'
import { orderSampleKind, orderSampleRestriction } from '../services/order-report-draft'
import { isPigmentSample } from '../services/pigment-analysis'
import { samplesService } from '../services/resources'
import { ordersService, sampleOriginLabels, type ServiceOrderDetail } from '../services/service-orders'
import { Badge, Heading, Modal, Panel } from './common'
import { CollectionSheet } from './CollectionSheet'
import { OrderReception } from './OrderReception'
import { OrderReportSamples } from './OrderReportSamples'
import { OrderRouteSamples } from './OrderRouteSamples'
import { PigmentAnalysis } from './PigmentAnalysis'
import { RouteDispatch } from './RouteDispatch'
import { orderStops, ServiceOrderDocument, serviceOrderLogo } from './ServiceOrderDocument'
import { SampleForm } from './SampleForm'
import { inspectionLabels } from './SampleInspection'
import { LabelPrint, SampleLabelCards, printLabels, useBottleLabels, type PrintableLabel } from './SampleLabels'

const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date())
const collectionStages=['Preparar coleta','Registrar retorno','Receber e encerrar']
const deliveryStages=['Cadastrar amostras','Receber e encerrar']
type Editor='field-batch'|'plan'|'link'|'dispatch'|'print'|'order-print'|'labels'|'receive'|'sample'|'report'
const errorText=(error:unknown)=>error instanceof Error?error.message:'Não foi possível concluir a operação.'

export function OperationalOrder({id,base,laboratoryId:lab}:{id:string;base:string;laboratoryId?:string}) {
 const [order,setOrder]=useState<ServiceOrderDetail>()
 const [routes,setRoutes]=useState<Route[]>()
 const [routeError,setRouteError]=useState('')
 const [error,setError]=useState('')
 const [reload,setReload]=useState(0)
 const [editor,setEditor]=useState<Editor>()
 const [dispatch,setDispatch]=useState<Route>()
 const [execution,setExecution]=useState<OrderFieldPoint>()
 const [confirming,setConfirming]=useState(false)
 const [params,setParams]=useSearchParams()
 const {hash}=useLocation()
 const initialRoute=params.get('vincularRota')??undefined
 const loaded=Boolean(order)
 useEffect(()=>{
  if(loaded&&hash==='#proxima-acao')document.getElementById('proxima-acao')?.focus()
 },[loaded,hash])
 useEffect(()=>{
  let active=true
  setError('')
  ordersService.detail(id,lab).then(order=>{if(active)setOrder(order)})
   .catch(error=>{if(active)setError(error instanceof ApiError&&error.status===404?'Ordem de serviço não encontrada.':errorText(error))})
  return()=>{active=false}
 },[id,lab,reload])
 const own=order?.sampleOrigin==='OWN_COLLECTION'
 const summaries=order?.collectionRoutes??[]
 const routeKey=summaries.map(route=>route.id).join(',')
 useEffect(()=>{
  if(!routeKey){setRoutes([]);return}
  let active=true
  setRoutes(undefined);setRouteError('')
  Promise.all(routeKey.split(',').map(id=>collectionRoutesService.detail(id,lab)))
   .then(routes=>{if(active)setRoutes(routes)})
   .catch(error=>{if(active)setRouteError(errorText(error))})
  return()=>{active=false}
 },[routeKey,lab,reload])
 const closed=order?.nextStep==='COMPLETED'
 const pendingDispatch=summaries.filter(route=>!route.dispatchedAt)
 const pendingField=summaries.filter(route=>route.executionPending)
 const soilWorkspace=Boolean(order?.soilAnalysisEnabled&&order.samples.some(sample=>sample.active!==false&&orderSampleKind(sample.type)==='SOIL'))
 const soilSamples=order?.samples.filter(sample=>sample.active!==false&&orderSampleKind(sample.type)==='SOIL')??[]
 const soilPending=soilWorkspace&&Boolean(order?.pending.soilAnalysis?.length)
 const methodPending=Boolean(order?.pending.benchAnalysis?.length)
 const analysisWorkspace=soilWorkspace||Boolean(order?.samples.some(sample=>sample.benchAssays?.length))
 const analysisPending=methodPending||soilPending
 const hasBenchSamples=Boolean(order?.samples.some(sample=>!orderSampleRestriction(sample)))
 const reportedSamples=new Set(order?.reports.flatMap(report=>report.sampleIds??[]))
 const reportMatrices=(['WATER','SOIL'] as const).filter(kind=>order?.operationalClosedAt&&order.samples.some(sample=>
  !reportedSamples.has(sample.id)&&!orderSampleRestriction(sample)&&orderSampleKind(sample.type)===kind))
 const receiptStages=own?collectionStages:deliveryStages
 const stages=analysisWorkspace?[...receiptStages,'Análise','Laudo']:receiptStages
 const soilPath=base+'/service-orders/'+id+'/calculations'
 const planning=own&&(!summaries.length||pendingDispatch.length>0||!order?.collectionDocumentsPrintedAt)
 const step=own?(planning?0:pendingField.length?1:2):(order?.samples.some(sample=>sample.active!==false)?1:0)
 const workflowStep=closed&&analysisWorkspace?(analysisPending?receiptStages.length:receiptStages.length+1):step
 const hasArrivals=Boolean(order?.samples.some(sample=>sample.active!==false&&sample.collectedAt))
 const points=routes?.flatMap(route=>route.stops.map(stop=>({route,stop})))??[]
 const selectable=points.filter(({route,stop})=>route.dispatchedAt&&!stop.outcome&&
  stop.plannedBottles.some(({sample})=>sample.serviceOrderId===id&&sample.active!==false))
 const nextPoint=points.find(({route,stop})=>route.dispatchedAt&&!stop.outcome)
 const nextDispatch=routes?.find(route=>route.id===pendingDispatch[0]?.id)
 const activeSamples=order?.samples.filter(sample=>sample.active!==false)??[]
 const linkedSamples=new Set(points.flatMap(({stop})=>[stop.sampleId,...stop.plannedBottles.map(bottle=>bottle.sample.id)]))
 const unlinkedSamples=order?.samples.filter(sample=>!linkedSamples.has(sample.id))??[]
 function refreshExecution(){
  setExecution(undefined)
  setRoutes(undefined)
  setReload(value=>value+1)
 }
 const labels=routes?.flatMap(route=>route.stops.flatMap<PrintableLabel>(stop=>stop.plannedBottles.length
  ? stop.plannedBottles.filter(b=>b.sample.serviceOrderId===id&&b.sample.active!==false).map(b=>({
   id:stop.id+':'+b.sample.id+':'+b.number, identification:b.sample.identification, origin:'Coleta própria',
   serviceOrderNumber:order?.number, location:stop.location, bottleNumber:b.number,
   bottleRef:{stopId:stop.id,sampleId:b.sample.id,number:b.number},
  })) : stop.serviceOrderId===id ? Array.from({length:stop.bottles},(_,index)=>({
   id:stop.id+':'+index,identification:stop.sampleCode,origin:'Coleta própria',serviceOrderNumber:order?.number,
   location:stop.location,pointCode:stop.pointCode,laboratory:order?.laboratory?.name,bottleNumber:index+1,
  })) : []))
 const refresh=async()=>{
  setOrder(await ordersService.detail(id,lab))
  setReload(value=>value+1)
 }
 async function confirmPrinting(){
  if(confirming)return
  setConfirming(true);setError('')
  try {
   setOrder(await ordersService.confirmCollection(id,'printing',summaries.map(route=>route.id),lab))
   closeEditor()
  } catch(error){setError(errorText(error))}
  finally{setConfirming(false)}
 }
 function closeEditor(){
  setEditor(undefined)
  if(initialRoute){
   const next=new URLSearchParams(params)
   next.delete('vincularRota')
   setParams(next,{replace:true})
  }
 }
 return <>
  <Link className="button order-back-button" to={base+'/service-orders'}>
   <ArrowLeft size={17} aria-hidden="true"/>Voltar às ordens de serviço
  </Link>
  <Heading title={order?'OS '+order.number:'Ordem de serviço'} action={order&&<div className="order-row-actions">
   <Badge tone={closed?'assinado':'aguardando_validacao'}>{closed?'Encerrada':'Em andamento'}</Badge>
   <button className="button" disabled={Boolean(routeKey)&&!routes} onClick={()=>setEditor('order-print')}>Imprimir OS</button>
  </div>}/>
  {error&&editor!=='print'&&<p className="error" role="alert">{error} <button className="text-button" onClick={()=>setReload(value=>value+1)}>Tentar novamente</button></p>}
  {!order&&!error&&<p role="status">Carregando ordem…</p>}
  {order&&<>
   <dl className="order-service-summary order-compact-summary">
    <div><dt>Atendimento</dt><dd>{order.internalUnit||order.client?.name||'Não informado'}</dd></div>
    <div><dt>Serviço</dt><dd>{order.requestedService||'Não informado'}</dd></div>
    <div><dt>Origem</dt><dd>{order.sampleOrigin?sampleOriginLabels[order.sampleOrigin]:'Não informada'}</dd></div>
    <div><dt>Prazo</dt><dd>{order.deliveryDueDate?date(order.deliveryDueDate):'Sem prazo'}</dd></div>
   </dl>
   {order.operationalClosedAt&&<OfficialOrderPdfs id={id} number={order.number} lab={lab}/>}
   <ol className="operational-stages" aria-label="Etapas da ordem">
    {stages.map((title,index)=><li key={title} aria-current={(!closed||analysisWorkspace)&&index===workflowStep?'step':undefined}>
     <span>{index+1}</span>{title}{((closed&&!analysisWorkspace)||index<workflowStep)&&<small>Concluída</small>}
    </li>)}
   </ol>
   <section id="proxima-acao" tabIndex={-1} className={closed?'order-next-action order-next-report':'order-next-action'}>
    <h2>{closed?'Recebimento concluído':stages[step]}</h2>
    {closed?<>
     <p>{order.operationalClosedAt?'Encerrada em '+new Date(order.operationalClosedAt).toLocaleString('pt-BR')+'.':'Atendimento concluído.'}</p>
     {hasBenchSamples?<>
      <p>Na bancada, atribua os ensaios e aprove os resultados. Depois, selecione as amostras da matriz para preparar o laudo vinculado à OS.</p>
      <div className="order-row-actions">
       <Link className="button primary" to={soilPath}>Ir para análise de bancada</Link>
       {reportMatrices.map(kind=><Link key={kind} className="button primary"
        to={soilPath+'?'+new URLSearchParams({matriz:kind,etapa:'laudo'})}>
        Criar laudo desta matriz · {benchMatrixLabels[kind]} <ArrowRight size={16} aria-hidden="true"/>
       </Link>)}
       {order.reports.length>0&&<a className="button" href="#laudos-da-os" onClick={()=>{
        const panel=document.getElementById('laudos-da-os')
        if(panel instanceof HTMLDetailsElement)panel.open=true
       }}>Ver laudos da OS</a>}
      </div>
     </>:<>
      <p>Nenhuma amostra aceita para análise. {order.pending.recollection.length?'Consulte as amostras rejeitadas para acompanhar a recoleta.':'Confira a situação de recebimento na lista de amostras.'}</p>
      {order.samples.length>0&&<a className="button" href="#amostras-da-os">Consultar amostras e inspeção</a>}
      <OrderReportNextAction order={order} base={base} selectSamples={()=>setEditor('report')}/>
     </>}
    </>:<>
     {own&&planning&&<>
      {!summaries.length?<p>Crie ou vincule uma rota com os pontos de coleta, amostras e frascos previstos.</p>:
       pendingDispatch.length?<p>{pendingDispatch.length} rota(s) aguardando saída · {activeSamples.length} amostra(s) prevista(s).</p>:
        <p>Saída registrada. Imprima a OS, as fichas e as etiquetas e confirme a impressão para liberar o retorno.</p>}
      <div className="order-row-actions">
       {!summaries.length&&<button className="button primary" onClick={()=>setEditor('plan')}>Nova rota de coleta</button>}
       {pendingDispatch.length>0&&<button className="button primary" disabled={!nextDispatch} onClick={()=>{
        setDispatch(nextDispatch);setEditor('dispatch')
       }}>Registrar saída{pendingDispatch.length>1&&nextDispatch?.name?' · '+nextDispatch.name:''}</button>}
       {summaries.length>0&&!pendingDispatch.length&&<button className="button primary" disabled={!routes} onClick={()=>setEditor('print')}>Abrir documentos da coleta</button>}
       {pendingDispatch.length>0&&<button className="button" onClick={()=>setEditor('plan')}>Nova rota</button>}
       {(!summaries.length||pendingDispatch.length>0)&&<button className="button" onClick={()=>setEditor('link')}>Vincular rota existente</button>}
      </div>
     </>}
     {own&&step===1&&<>
      <p aria-live="polite">{points.filter(({stop})=>stop.outcome).length} de {points.length||'—'} pontos registrados · {activeSamples.length} amostra(s) na OS.</p>
      <button className="button primary" disabled={!nextPoint} onClick={()=>{
       if(selectable.length)setEditor('field-batch')
       else setExecution(nextPoint)
      }}>Registrar coleta</button>
     </>}
     {(!own||step===2)&&<>
      <p>{order.pending.reception.length?order.pending.reception.length+' amostra(s) aguardando conferência.':
       hasArrivals?'Conferências registradas.':own?'Nenhuma amostra coletada. Os resultados dos pontos serão mantidos.':'Cadastre as amostras entregues para conferir o recebimento.'}</p>
      <div className="order-row-actions">
       {!own&&<button className={step===0?'button primary':'button'} onClick={()=>setEditor('sample')}>Cadastrar amostra entregue</button>}
       {(hasArrivals||own&&summaries.length>0)&&<button className="button primary" disabled={own&&!routes}
        onClick={()=>setEditor('receive')}>{order.pending.reception.length||own&&hasArrivals&&summaries.some(route=>!route.boxReceived)?'Conferir recebimento':'Encerrar OS'}</button>}
      </div>
      {hasArrivals&&<p>{soilWorkspace?'Após a inspeção, encaminhe as amostras de solo aceitas para análise. Encerre o recebimento para abrir o laudo.':'Depois de concluir o recebimento e encerrar a OS, o próximo passo é preparar o laudo das amostras aceitas.'}</p>}
     </>}
    </>}
    {routeError&&<p className="error" role="alert">{routeError} <button className="text-button" onClick={()=>setReload(value=>value+1)}>Tentar novamente</button></p>}
    {own&&routes===undefined&&!routeError&&<p role="status">Carregando rotas vinculadas…</p>}
   </section>
   <p><Link className="button" to={soilPath}>Ensaios e fichas de bancada</Link></p>
   {soilWorkspace&&soilSamples.length>0&&<Panel title="Análise de solo">
    <div className="table-wrap"><table>
     <thead><tr><th>Código analítico</th><th>Profundidade</th><th>Recebimento</th><th>Situação da análise</th><th>Ação</th></tr></thead>
     <tbody>{soilSamples.filter(sample=>!sample.benchAssays?.length).map(sample=><tr key={sample.id}>
      <th scope="row">{sample.identification}</th><td>{sample.depth||'—'}</td>
      <td>{sample.inspectionDecision ? inspectionLabels[sample.inspectionDecision] : 'Aguardando inspeção'}
       {sample.inspectionReason&&<small className="cell-sub">{sample.inspectionReason}</small>}</td>
      <td>{sample.soilAnalysis ? soilAnalysisStages[sample.soilAnalysis.stage] : 'Análise indisponível'}</td>
      <td>{sample.soilAnalysis&&<Link className="button small" to={soilPath+'?'+new URLSearchParams({amostra:sample.id})}>Análise de solo</Link>}</td>
     </tr>)}</tbody>
    </table></div>
   </Panel>}
   {own&&summaries.length>0&&<details className="operational-reports">
    <summary>Rotas e documentos da coleta ({summaries.length})</summary>
    <ul className="order-linked-routes">{summaries.map(route=><li key={route.id}>
     <Link to={base+'/collection-routes/'+route.id+'?'+new URLSearchParams({os:id,acao:'executar-rota'})}>{route.name||'Rota de coleta'}</Link>
     <span>{date(route.plannedDate)} · {route.collector} · {route.dispatchedAt?route.executionPending?'Em campo':'Execução registrada':'Planejada'}</span>
    </li>)}</ul>
    <button className="button" disabled={!routes} onClick={()=>setEditor('print')}>Ver documentos e reimprimir</button>
   </details>}
   {(points.length>0||unlinkedSamples.length>0)&&<div id="amostras-da-os"><Panel title={own?'Pontos e amostras':'Amostras entregues'}>
    <div className="table-wrap"><table className="order-execution-table">
     <thead><tr><th scope="col">{own?'Ponto / origem':'Origem'}</th><th scope="col">Amostras</th><th scope="col">Situação</th></tr></thead>
     <tbody>
      {points.map(({route,stop})=>{
       const ids=new Set([stop.sampleId,...stop.plannedBottles.map(bottle=>bottle.sample.id)])
       const samples=order.samples.filter(sample=>ids.has(sample.id))
       if(!samples.length&&stop.serviceOrderId!==id&&(!own||step!==1||stop.outcome))return null
       return <tr key={stop.id}>
        <th scope="row">{stop.location}<small className="cell-sub">{route.name||'Rota de coleta'}</small></th>
        <td><ul className="order-sample-codes">{samples.map(sample=><li key={sample.id}>
         <OrderSampleStatus sample={sample} base={base} orderId={id}/>
        </li>)}</ul>{!samples.length&&(stop.sampleCode||'Ponto da rota')}</td>
        <td><Badge tone={stop.outcome?'teal':'aguardando_validacao'}>{stop.outcome?outcomeLabels[stop.outcome]:'Prevista'}</Badge>
         {stop.reason&&<small className="cell-sub">{stop.reason}</small>}
         {!closed&&step===1&&!stop.outcome&&route.dispatchedAt&&<button className="text-button order-point-exception"
          onClick={()=>setExecution({route,stop})}>Registrar somente este ponto</button>}</td>
       </tr>
      })}
      {unlinkedSamples.map(sample=><tr key={sample.id}>
       <th scope="row">{sample.collectionPoint||sample.origin||'—'}</th>
       <td><OrderSampleStatus sample={sample} base={base} orderId={id}/></td>
       <td>{sample.active===false?'Inativa':sample.inspectionDecision?inspectionLabels[sample.inspectionDecision]:sample.collectedAt?'Aguardando recebimento':'Prevista'}</td>
      </tr>)}
     </tbody>
    </table></div>
   </Panel></div>}
   <details id="laudos-da-os" className="operational-reports">
    <summary>Laudos{order.reports.length?' ('+order.reports.length+')':''}</summary>
    <div className="order-row-actions">
     {hasArrivals&&(order.operationalClosedAt
      ? <Link className="button" to={base+'/service-orders/'+id+'/calculations'}>Cálculos e laudo da OS</Link>
      : <button className="button" onClick={()=>setEditor('report')}>Criar laudo a partir da OS</button>)}
     <Link className="button" to={base+'/reports/new?os='+id}>Criar laudo manualmente ou usar PDF</Link>
    </div>
    {order.reports.map(report=><p key={report.id}><Link to={base+'/reports/'+report.id+'?os='+id}>{report.identification}</Link></p>)}
   </details>
   {!order.operationalClosedAt&&order.samples.some(sample=>sample.active!==false&&sample.collectedAt&&isPigmentSample(sample.type)&&!sample.benchAssays?.some(assay=>assay.kind==='PIGMENTS'))&&
    <details className="operational-reports"><summary>Clorofila e feofitina</summary>
     <PigmentAnalysis orderId={id} laboratoryId={lab} samplePath={sampleId=>base+'/samples/'+sampleId+'#pigmentos'}/>
    </details>}
   {!closed&&editor==='plan'&&<FieldPlanner orderNumber={order.number} lab={lab} recurring={false} defaultDate={today()}
    onClose={closeEditor} onSave={async data=>{
     if('recurrence' in data)return
     await collectionRoutesService.createField({...data,orderId:id},lab)
     await refresh()
    }}/>}
   {!closed&&(editor==='link'||initialRoute&&planning)&&<OrderRouteSamples laboratoryId={lab} initialRouteId={initialRoute}
    onClose={closeEditor} onLink={async(routeId,sampleIds)=>{
     await collectionRoutesService.linkOrder(routeId,id,sampleIds,lab);await refresh()
    }}/>}
   {!closed&&editor==='dispatch'&&dispatch&&<RouteDispatch route={dispatch} lab={lab} onClose={closeEditor}
    onSaved={updated=>{
     setDispatch(updated)
     if(updated.dispatchedAt){
      setOrder(current=>current&&({...current,collectionRoutes:current.collectionRoutes?.map(route=>
       route.id===updated.id?{...route,dispatchedAt:updated.dispatchedAt}:route)}))
      void refresh().catch(error=>setError(errorText(error)))
     }
    }}/>}
   {!closed&&execution&&<RoutePointExecution route={execution.route} stop={execution.stop} lab={lab}
    onClose={()=>setExecution(undefined)} onSaved={refreshExecution}/>}
   {!closed&&editor==='field-batch'&&<OrderFieldBatch orderId={id} points={selectable} lab={lab}
    onClose={closeEditor} onSaved={()=>{closeEditor();refreshExecution()}}/>}
   {editor==='order-print'&&<OrderDocuments order={order} routes={routes??[]} labels={[]} lab={lab}
    onClose={closeEditor} confirming={false} confirmationError="" orderOnly/>}
   {editor==='print'&&routes&&<OrderDocuments order={order} routes={routes} labels={labels??[]} lab={lab}
    onClose={closeEditor} onLabels={()=>setEditor('labels')} onConfirm={!closed&&!pendingDispatch.length&&!order.collectionDocumentsPrintedAt?confirmPrinting:undefined}
    confirming={confirming} confirmationError={error}/>}
   {editor==='labels'&&<LabelPrint title="Etiquetas da ordem de serviço" labels={labels} laboratoryId={lab} onClose={()=>setEditor('print')}/>}
   {!closed&&editor==='receive'&&routes&&<OrderReception order={order} routes={routes} lab={lab} onClose={closeEditor} onSave={updated=>{
    setOrder(updated);setReload(value=>value+1)
    if(updated.nextStep==='COMPLETED')requestAnimationFrame(()=>document.getElementById('proxima-acao')?.focus())
   }}/>}
   {!closed&&editor==='sample'&&<SampleForm orderNumber={order.number} onClose={closeEditor} onSave={async fields=>{
    await samplesService.create(fields,lab,id);await refresh()
   }}/>}
   {editor==='report'&&<OrderReportSamples order={order} base={base} onClose={closeEditor}/>}
  </>}
 </>
}

function OrderReportNextAction({order,base,selectSamples}:{
 order:ServiceOrderDetail;base:string;selectSamples:()=>void
}) {
 const draft=order.reports.find(report=>report.stage==='DRAFT')
 const linked=new Set(order.reports.flatMap(report=>report.sampleIds??[]))
 const available=order.samples.filter(sample=>!linked.has(sample.id)&&!orderSampleRestriction(sample))
 const single=available.length===1?available[0]:undefined
 const kind=single&&orderSampleKind(single.type)
 const orderQuery=new URLSearchParams({os:order.id})
 const reportPath=base+'/reports/'
 if(draft)return <>
  <h3>Continuar o laudo</h3>
  <p>O rascunho {draft.identification} já está vinculado a esta OS.</p>
  <Link className="button primary" to={reportPath+draft.id+'?'+orderQuery}>Abrir rascunho <ArrowRight size={16} aria-hidden="true"/></Link>
 </>
 if(available.length>0&&order.reports.every(report=>report.sampleIds?.length))return <>
  <h3>Criação do laudo</h3>
  <p>A próxima etapa é elaborar o laudo com os dados desta OS e das amostras aceitas.</p>
  {order.operationalClosedAt?<Link className="button primary" to={base+'/service-orders/'+order.id+'/calculations'}>
   Criar laudo a partir da OS <ArrowRight size={16} aria-hidden="true"/>
  </Link>:single&&kind?<Link className="button primary" to={reportPath+'new?'+new URLSearchParams({
   os:order.id,matriz:kind,amostras:single.id,
  })}>Criar laudo a partir da OS <ArrowRight size={16} aria-hidden="true"/></Link>
   :<button className="button primary" onClick={selectSamples}>Criar laudo a partir da OS <ArrowRight size={16} aria-hidden="true"/></button>}
 </>
 if(order.reports.length)return <>
  <h3>Laudos vinculados</h3>
  <p>Acompanhe o andamento dos documentos desta OS.</p>
  <a className="button" href="#laudos-da-os" onClick={()=>{
   const panel=document.getElementById('laudos-da-os')
   if(panel instanceof HTMLDetailsElement)panel.open=true
  }}>Ver laudos da OS <ArrowRight size={16} aria-hidden="true"/></a>
 </>
 if(order.samples.some(sample=>sample.active!==false&&sample.collectedAt&&
  (sample.inspectionDecision==='ACCEPTED'||sample.inspectionDecision==='ACCEPTED_WITH_RESERVATION')))return <>
  <h3>Criação do laudo</h3>
  <p>Para seguir, escolha um modelo ou importe um PDF para vincular a esta OS.</p>
  <Link className="button primary" to={reportPath+'new?'+orderQuery}>Criar laudo <ArrowRight size={16} aria-hidden="true"/></Link>
 </>
 return <p>Esta OS foi encerrada sem amostras aceitas para elaboração de laudo.</p>
}

function OrderSampleStatus({sample,base,orderId}:{sample:ServiceOrderDetail['samples'][number];base:string;orderId:string}) {
 return <>
  {sample.collectedAt?<Link to={base+'/samples/'+sample.id} state={{fromServiceOrder:true,originOrder:orderId}}>{sample.identification}</Link>:sample.identification}
  {sample.inspectionDecision&&<small> · {inspectionLabels[sample.inspectionDecision]}</small>}
  {sample.inspectionReason&&<small className="cell-sub">{sample.inspectionReason}</small>}
 </>
}

function OrderDocuments({order,routes,labels,lab,onClose,onLabels,onConfirm,confirming,confirmationError,orderOnly=false}:{
 order:ServiceOrderDetail;routes:Route[];labels:PrintableLabel[];lab?:string;onClose:()=>void;onLabels?:()=>void
 onConfirm?:()=>void;confirming:boolean;confirmationError:string;orderOnly?:boolean
}) {
 const [profiles,setProfiles]=useState<FieldProfile[]>()
 const [error,setError]=useState('')
 const logo=serviceOrderLogo(order)
 const [loadedLogo,setLoadedLogo]=useState<string>()
 const enriched=useBottleLabels(labels,lab)
 const printReady=(!logo||loadedLogo===logo)&&(orderOnly||Boolean(profiles)&&enriched.ready)
 useEffect(()=>{
  let active=true
  if(orderOnly)return
  fieldOperations.profiles(lab).then(data=>{if(active)setProfiles(data)}).catch(error=>{if(active)setError(errorText(error))})
  return()=>{active=false}
 },[lab,orderOnly])
 return <Modal title={orderOnly?"Ordem de serviço":"Documentos da coleta"} onClose={()=>{if(!confirming)onClose()}}>
  {!orderOnly&&<p>Imprima o conjunto ou use a impressão separada para as etiquetas.</p>}
  {(error||confirmationError||enriched.error)&&<p role="alert" className="error">{error||confirmationError||enriched.error}</p>}
  {!orderOnly&&!profiles&&!error&&<p role="status">Carregando fichas…</p>}
  <div className="modal-actions">
   {!!labels.length&&<button className="button" disabled={confirming} onClick={onLabels}>Imprimir só etiquetas</button>}
   <button className={onConfirm?'button':'button primary'} disabled={!printReady||confirming} onClick={()=>void printLabels('.order-label-grid').catch(()=>setError('Não foi possível carregar os códigos QR.'))}>{orderOnly?"Imprimir OS":"Imprimir documentos"}</button>
   {onConfirm&&<button className="button primary" disabled={!printReady||confirming} onClick={onConfirm}>
    {confirming?'Confirmando…':'Confirmar impressão'}
   </button>}
  </div>
  <div className="collection-sheet-print">
   <ServiceOrderDocument order={order} routes={routes} logo={logo} onLogoReady={()=>setLoadedLogo(logo)}/>
   {!orderOnly&&routes.map(route=><div key={route.id}>{orderStops(route,order.id)
    .map(stop=><CollectionSheet key={stop.id} route={route} stop={{...stop,plannedBottles:stop.plannedBottles.filter(b=>b.sample.serviceOrderId===order.id&&b.sample.active!==false)}} profile={profiles?.find(row=>row.collectionType===stop.collectionType)}/>)}</div>)}
   {!!enriched.labels?.length&&<section className="order-print-labels"><h3>Etiquetas da coleta</h3><SampleLabelCards labels={enriched.labels} className="order-label-grid"/></section>}
  </div>

 </Modal>
}
