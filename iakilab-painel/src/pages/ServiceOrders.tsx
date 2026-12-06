import { isPigmentSample } from '../services/pigment-analysis'
import { PigmentAnalysis } from '../components/PigmentAnalysis'
import { useEffect, useRef, useState, type FormEvent, type Ref } from 'react'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import './service-orders.css'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Badge, Heading, Modal, Panel, SearchBox, usePaths } from '../components/common'
import { OrderReportSamples } from '../components/OrderReportSamples'
import { OrderRouteSamples } from '../components/OrderRouteSamples'
import { collectionRoutesService } from '../services/collection-routes'
import { SampleForm } from '../components/SampleForm'
import { date } from '../data/demo'
import type { ClientDTO } from '../types/report'
import { ApiError } from '../services/api'
import { SampleLabels } from '../components/SampleLabels'
import { inspectionLabels } from '../components/SampleInspection'
import { useAuth } from '../context/AuthContext'
import { clientsService, samplesService } from '../services/resources'
import { reportsService } from '../services/reports'
import { ordersService, sampleOriginLabels, type SampleOrigin, type ServiceOrderSummary, type ServiceOrderDetail, type OrderNextStep, type OrderReport, type OrderSample, type OrderCollectionRoute } from '../services/service-orders'

const stepLabels: Record<OrderNextStep, string> = {
 REGISTER_SAMPLES: 'Cadastrar ou vincular amostras',
 COMPLETE_VISIT: 'Concluir visita',
 RECEIVE_SAMPLES: 'Registrar recebimento',
 REVIEW_RECOLLECTION: 'Avaliar recoleta',
 ANALYZE_SAMPLES: 'Registrar resultados',
 LINK_REPORT: 'Vincular laudo',
 PREPARE_REPORT: 'Preparar laudo para revisão',
 REVIEW_REPORT: 'Revisar laudo',
 ISSUE_REPORT: 'Emitir e assinar laudo',
 COMPLETED: 'Fluxo concluído',
}

const statusLabels: Record<OrderNextStep, string> = {
 REGISTER_SAMPLES: 'Aguardando cadastro de amostras',
 COMPLETE_VISIT: 'Visita em aberto',
 RECEIVE_SAMPLES: 'Aguardando recebimento',
 REVIEW_RECOLLECTION: 'Recoleta pendente',
 ANALYZE_SAMPLES: 'Análises pendentes',
 LINK_REPORT: 'Aguardando vínculo de laudo',
 PREPARE_REPORT: 'Laudo em preparação',
 REVIEW_REPORT: 'Laudo em revisão',
 ISSUE_REPORT: 'Aguardando emissão e assinatura',
 COMPLETED: 'Concluída',
}

const orderStages = ['Cliente', 'Serviço e coleta', 'Recebimento', 'Análise', 'Laudos']

const stageByTask: Record<OrderNextStep, number> = {
 REGISTER_SAMPLES: 1,
 COMPLETE_VISIT: 1,
 RECEIVE_SAMPLES: 2,
 REVIEW_RECOLLECTION: 2,
 ANALYZE_SAMPLES: 3,
 LINK_REPORT: 4,
 PREPARE_REPORT: 4,
 REVIEW_REPORT: 4,
 ISSUE_REPORT: 4,
 COMPLETED: 4,
}

const reportLabels: Record<OrderReport['stage'], string> = {
 DRAFT: 'Rascunho',
 AWAITING_VALIDATION: 'Aguardando revisão',
 VALIDATED: 'Validado · assinatura pendente',
 ISSUED: 'Emitido · assinatura não verificada',
}

function OrderStatus({step}:{step:OrderNextStep}) {
 return step==='COMPLETED' ? <Badge tone="assinado">Concluída</Badge> : <Badge tone="aguardando_validacao">Pendente</Badge>
}

export function ServiceOrders() {
 const {demo,base}=usePaths()
 const {user}=useAuth()
 if(demo)return <Navigate to={base} replace/>
 return <ServiceOrdersContent key={JSON.stringify([user?.id,user?.laboratoryId])}
  base={base} laboratoryId={user?.laboratoryId}/>
}

function ServiceOrdersContent({base,laboratoryId}:{base:string; laboratoryId?:string}) {
 const [orders,setOrders]=useState<ServiceOrderSummary[]>()
 const [status,setStatus]=useState('all')
 const [listError,setListError]=useState('')
 useEffect(()=>{
  let active=true
  ordersService.list(laboratoryId).then(value=>{if(active)setOrders(value)})
   .catch(error=>{if(active)setListError(error.message)})
  return()=>{active=false}
 },[laboratoryId])
 const visible=orders?.filter(order=>status==='all'||(order.nextStep==='COMPLETED')===(status==='completed'))
 return <>
  <Heading title="Ordens de serviço" description="Acompanhe a situação e a próxima tarefa de cada ordem."
   action={<Link className="button primary" to={base+'/service-orders/new'}>Nova OS</Link>}/>
  <Panel title="Ordens cadastradas">
   {orders&&<div className="order-filters" role="group" aria-label="Filtrar por situação">
    {[
     ['all','Todas',orders.length],
     ['pending','Pendentes',orders.filter(order=>order.nextStep!=='COMPLETED').length],
     ['completed','Concluídas',orders.filter(order=>order.nextStep==='COMPLETED').length],
    ].map(([value,label,count])=><button key={value} type="button"
     className={'button small'+(status===value?' primary':'')} aria-pressed={status===value}
     onClick={()=>setStatus(String(value))}>{label} ({count})</button>)}
   </div>}
   {listError ? <p role="alert" className="error">{listError}</p> : !visible ?
    <p role="status">Carregando ordens…</p> : visible.length ?
    <ul className="order-list">
     {visible.map(order=><li className="order-list-item" key={order.id}>
      <div className="order-list-heading">
       <div><h3>OS {order.number}</h3><p>{order.internalUnit||order.client?.name||'Atendimento sem identificação'}</p></div>
       <OrderStatus step={order.nextStep}/>
      </div>
      {order.requestedService&&<p>{order.requestedService}</p>}
      <dl className="order-list-info">
       <div><dt>Prazo acordado</dt><dd>{order.deliveryDueDate?date(order.deliveryDueDate):'Sem prazo'}</dd></div>
       <div><dt>Visita</dt><dd>{order.visitCompletedAt?'Encerrada':order.sampleOrigin==='EXTERNAL_DELIVERY'?'Não se aplica':'Em aberto'}</dd></div>
       {order.nextStep!=='COMPLETED'&&<div className="order-list-next"><dt>Próxima tarefa</dt><dd>{stepLabels[order.nextStep]}</dd></div>}
      </dl>
      <Link className="button small order-details-link" aria-label={'Ver detalhes da OS '+order.number} to={base+'/service-orders/'+order.id}>
       Ver detalhes <ArrowRight size={16} aria-hidden="true"/>
      </Link>
     </li>)}
    </ul> : <p>{orders?.length?'Nenhuma ordem nesta situação.':'Nenhuma ordem de serviço cadastrada.'}</p>}
  </Panel>
 </>
}

function OrderStages({stage,completedThrough,stagesRef}:{
 stage:number; completedThrough:number; stagesRef:Ref<HTMLDivElement>
}) {
 return <div ref={stagesRef} className="form-stages order-stages" role="group" aria-label="Etapas da ordem de serviço">
  {orderStages.map((name,index)=>{
   const done=index<=completedThrough
   return <div key={name} className={index===stage?'current':done?'done':''}
    aria-current={index===stage?'step':undefined}>
    <span aria-hidden="true">{done?<Check size={16}/>:index+1}</span>
    <div><small>ETAPA {index+1}{index===stage?' · ATUAL':''}</small><strong>{name}</strong></div>
    {done&&<span className="order-stage-completed">Concluída</span>}
   </div>
  })}
 </div>
}

export function NewServiceOrder() {
 const {demo,base}=usePaths()
 const {user}=useAuth()
 if(demo)return <Navigate to={base} replace/>
 return <NewServiceOrderForm key={JSON.stringify([user?.id,user?.laboratoryId])}
  base={base} laboratoryId={user?.laboratoryId}/>
}

function NewServiceOrderForm({base,laboratoryId}:{base:string; laboratoryId?:string}) {
 const navigate=useNavigate()
 const stagesRef=useRef<HTMLDivElement>(null)
 const [stage,setStage]=useState(0)
 const [recipient,setRecipient]=useState<'client'|'unit'>('client')
 const [clientId,setClientId]=useState('')
 const [internalUnit,setInternalUnit]=useState('')
 const [requestedService,setRequestedService]=useState('')
 const [sampleOrigin,setSampleOrigin]=useState<SampleOrigin|''>('')
 const [deliveryDueDate,setDeliveryDueDate]=useState('')
 const [clients,setClients]=useState<ClientDTO[]>()
 const [clientError,setClientError]=useState('')
 const [clientRetry,setClientRetry]=useState(0)
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)

 useEffect(()=>{
  let active=true
  clientsService.list(laboratoryId).then(value=>{if(active)setClients(value)})
   .catch(error=>{if(active)setClientError(error.message)})
  return()=>{active=false}
 },[laboratoryId,clientRetry])

 function goToStage(target:number) {
  setError('')
  setStage(target)
  stagesRef.current?.scrollIntoView({block:'start'})
 }

 async function submit(event:FormEvent<HTMLFormElement>) {
  event.preventDefault()
  if(busy)return
  if(stage===0) {
   if(recipient==='client'?!clients?.some(client=>client.id===clientId):!internalUnit.trim()) {
    setError(recipient==='client'?'Selecione um cliente.':'Informe a unidade interna.')
    return
   }
   goToStage(1)
   return
  }
  if(!requestedService.trim()||!sampleOrigin) {
   setError('Informe o serviço solicitado e a origem das amostras.')
   return
  }
  setError('')
  setBusy(true)
  try {
   const order=await ordersService.create({
    ...(recipient==='client'?{clientId}:{internalUnit:internalUnit.trim()}),
    requestedService:requestedService.trim(),
    sampleOrigin,
    deliveryDueDate:deliveryDueDate||undefined,
   },laboratoryId)
   navigate(base+'/service-orders/'+order.id,{replace:true})
  } catch(error) {
   setError(error instanceof ApiError && error.status===409
    ? 'Houve um conflito ao criar a ordem. Tente novamente.'
    : error instanceof Error ? error.message : 'Não foi possível criar a OS.')
  } finally { setBusy(false) }
 }

 return <>
  <Link className="back-link" to={base+'/service-orders'}>Voltar às ordens de serviço</Link>
  <Heading title="Nova ordem de serviço" description="Preencha os dados da ordem de serviço por etapas."/>
  <OrderStages stage={stage} completedThrough={stage-1} stagesRef={stagesRef}/>
  <Panel title={`${stage+1}. ${orderStages[stage]}`}
   subtitle={stage===0?'Identifique o cliente ou a unidade interna.':'Informe o serviço solicitado e a origem das amostras.'}>
   <form className="report-form order-create-form" onSubmit={submit}>
    <fieldset disabled={busy}>
     {stage===0 ? <div className="form-grid">
      <label className="field">Atendimento
       <select value={recipient} onChange={event=>setRecipient(event.target.value==='unit'?'unit':'client')}>
        <option value="client">Cliente cadastrado</option>
        <option value="unit">Unidade interna</option>
       </select>
      </label>
      {recipient==='client' ? <label className="field">Cliente *
       <select name="clientId" required disabled={!clients?.length} value={clientId} onChange={event=>setClientId(event.target.value)}>
        <option value="">{clients?.length?'Selecione':clients?'Nenhum cliente cadastrado':clientError?'Clientes indisponíveis':'Carregando clientes…'}</option>
        {clients?.map(client=><option key={client.id} value={client.id}>{client.name}{client.document&&' · '+client.document}</option>)}
       </select>
      </label> : <label className="field">Unidade interna *
       <input required maxLength={200} value={internalUnit} onChange={event=>setInternalUnit(event.target.value)}/>
      </label>}
     </div> : <div className="form-grid">
      <label className="field">Serviço solicitado *
       <input required maxLength={200} value={requestedService} onChange={event=>setRequestedService(event.target.value)}/>
      </label>
      <label className="field">Origem das amostras *
       <select required value={sampleOrigin} onChange={event=>setSampleOrigin(event.target.value as SampleOrigin|'')}>
        <option value="">Selecione</option>
        {Object.entries(sampleOriginLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
       </select>
      </label>
      <label className="field">Prazo acordado
       <input type="date" value={deliveryDueDate} onChange={event=>setDeliveryDueDate(event.target.value)}/>
      </label>
     </div>}
     {stage===0&&recipient==='client'&&clientError&&<p role="alert" className="error">{clientError}{' '}
      <button className="text-button" type="button" onClick={()=>{setClientError('');setClientRetry(value=>value+1)}}>Tentar novamente</button>
     </p>}
     {error&&<p role="alert" className="error">{error}</p>}
     <div className="form-footer order-stage-footer">
      <button type="button" className="button" disabled={stage===0} onClick={()=>goToStage(0)}><ArrowLeft size={16}/>Voltar</button>
      <span aria-live="polite">Etapa {stage+1} de {orderStages.length}</span>
      <button className="button primary" type="submit" disabled={stage===0&&recipient==='client'&&!clients?.length}>
       {busy?'Criando OS…':stage===0?'Continuar':'Criar OS e continuar'}<ArrowRight size={16}/>
      </button>
     </div>
    </fieldset>
   </form>
  </Panel>
 </>
}

export function OrderDetail() {
 const {id}=useParams()
 const {base,demo}=usePaths()
 const {user}=useAuth()
 if(demo||!id)return <Navigate to={base+'/service-orders'} replace/>
 return <OrderDetailContent key={JSON.stringify([user?.id,user?.laboratoryId,id])} id={id} base={base} laboratoryId={user?.laboratoryId} canReview={user?.role==='ADMIN'}/>
}

function OrderDetailContent({id,base,laboratoryId,canReview}:{
 id:string; base:string; laboratoryId?:string; canReview:boolean
}) {
 const [order,setOrder]=useState<ServiceOrderDetail>()
 const [reviewedStage,setReviewedStage]=useState<number>()
 const [creatingReport,setCreatingReport]=useState(false)
 const stagesRef=useRef<HTMLDivElement>(null)
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const [creatingSample,setCreatingSample]=useState(false)
 const [selected,setSelected]=useState<string[]>([])
 const [printIds,setPrintIds]=useState<string[]>()
 const [confirmingVisit,setConfirmingVisit]=useState(false)
 const [detaching,setDetaching]=useState<OrderSample>()
 const [params,setParams]=useSearchParams()
 const initialRouteId=params.get('vincularRota')||undefined
 const [linkingRoute,setLinkingRoute]=useState(false)
 const [linkingSample,setLinkingSample]=useState(false)
 const [detachError,setDetachError]=useState('')
 useEffect(()=>{
  let active=true
  ordersService.detail(id,laboratoryId).then(value=>{if(active)setOrder(value)})
   .catch(error=>{if(active)setError(error.message)})
  return()=>{active=false}
 },[id,laboratoryId])
 async function update(operation:()=>Promise<ServiceOrderDetail>){
  if(busy)return
  setBusy(true)
  setError('')
  try{setOrder(await operation());setReviewedStage(stage);return true}
  catch(error){setError(error instanceof Error ? error.message : 'Não foi possível atualizar a OS.')}
  finally{setBusy(false)}
 }
 const ownCollection=order?.sampleOrigin==='OWN_COLLECTION'
 const routes=order?.collectionRoutes??[]
 const pendingRoute=order&&order.nextStep!=='COMPLETED'&&order.nextStep!=='REGISTER_SAMPLES'
  ? routes.find(route=>(route.executionPending||route.dispatchedAt===null)&&
    (!order.samples.some(sample=>sample.collectionOrigin?.route.id===route.id)||
     order.samples.some(sample=>sample.active!==false&&sample.collectionOrigin?.route.id===route.id&&sample.collectionOrigin.outcome===null)))
  : undefined
 const receptionId=order?.pending.reception[0]
 const activeTask=receptionId&&(pendingRoute||order?.nextStep==='COMPLETE_VISIT')
  ? 'RECEIVE_SAMPLES' : order?.nextStep
 const currentStage=order&&!pendingRoute ? stageByTask[order.nextStep] : 1
 const earlyReports=reviewedStage===4&&currentStage<4
 const stage=earlyReports?4:Math.min(reviewedStage ?? currentStage,currentStage)
 const atCurrentStage=stage===currentStage
 const showSampleActions=stage===1
 const sampleStageColumn=stage===3?'Análise':'Situação'
 const organizeCollection=ownCollection&&order?.nextStep==='REGISTER_SAMPLES'
 const visitApplicable=Boolean(order?.visitCompletedAt)||
  (order?.nextStep==='COMPLETE_VISIT'&&activeTask==='RECEIVE_SAMPLES'&&!pendingRoute)
 const actionRoute=receptionId?undefined:pendingRoute

 function closeRouteLink() {
  setLinkingRoute(false)
  if(initialRouteId){
   const next=new URLSearchParams(params)
   next.delete('vincularRota')
   setParams(next,{replace:true})
  }
 }

 function goToStage(target:number) {
  setReviewedStage(target===currentStage ? undefined : target)
  stagesRef.current?.scrollIntoView({block:'start'})
 }

 const samplePath=(sampleId:string)=>base+'/samples/'+sampleId
 const reportPath=(reportId:string)=>base+'/reports/'+reportId

 async function detachSample(sampleId:string) {
  if(busy)return
  setBusy(true)
  setDetachError('')
  try {
   setOrder(await ordersService.detachSample(id,sampleId,laboratoryId))
   setReviewedStage(undefined)
   setSelected(current=>current.filter(selectedId=>selectedId!==sampleId))
   setDetaching(undefined)
  } catch(error) {
   setDetachError(error instanceof Error ? error.message : 'Não foi possível desvincular a amostra.')
  } finally { setBusy(false) }
 }

 return <>
  <Link className="back-link" to={base+'/service-orders'}>Voltar às ordens de serviço</Link>
  <Heading title={order?'OS '+order.number:'Ordem de serviço'} description="Acompanhe as etapas da ordem de serviço." action={order&&<Badge tone={order.nextStep==='COMPLETED'?'assinado':'aguardando_validacao'}>
   {organizeCollection?'Aguardando vínculo de amostras':actionRoute?'Aguardando coleta':statusLabels[activeTask??order.nextStep]}
  </Badge>}/>
  {error&&!confirmingVisit&&!linkingSample&&<p role="alert" className="error">{error}</p>}
  {!order ? (!error&&<p role="status">Carregando ordem…</p>) : <>
   <OrderStages stage={stage} completedThrough={order.nextStep==='COMPLETED'?currentStage:currentStage-1} stagesRef={stagesRef}/>
   <Panel title={`${stage+1}. ${orderStages[stage]}`} className="order-step-panel">
   <div className="order-stage">
    {stage===0&&<dl>
     <dt>{order.internalUnit?'Unidade interna':'Cliente'}</dt>
     <dd>{order.internalUnit||order.client?.name||'Não informado'}</dd>
    </dl>}
    {stage===1&&<dl className="order-service-summary">
     <div><dt>Serviço solicitado</dt><dd>{order.requestedService||'Não informado'}</dd></div>
     <div><dt>Origem das amostras</dt><dd>{order.sampleOrigin?sampleOriginLabels[order.sampleOrigin]:'Não informada'}</dd></div>
     <div><dt>Prazo acordado</dt><dd>{order.deliveryDueDate?date(order.deliveryDueDate):'Não informado'}</dd></div>
     {!!routes.length&&<div><dt>Data prevista da coleta</dt><dd>{[...new Set(routes.map(route=>date(route.plannedDate)))].join(' · ')}</dd></div>}
    </dl>}
    {atCurrentStage&&order.nextStep!=='LINK_REPORT'&&<OrderNextAction order={order} nextStep={activeTask??order.nextStep}
     pendingRoute={actionRoute} base={base} canReview={canReview} busy={busy}
     onCompleteVisit={()=>setConfirmingVisit(true)} onCreateSample={()=>setCreatingSample(true)}
     onLinkRoute={()=>setLinkingRoute(true)}/>}
    {stage===1&&routes.length>0&&<section>
     <h3>Rotas vinculadas</h3>
     <ul className="order-linked-routes">{routes.map(route=><li key={route.id}>
      <Link to={base+'/collection-routes/'+route.id+'?os='+order.id}>{route.name||'Rota de coleta'}</Link>
      <span>{date(route.plannedDate)} · {route.collector} · {routeStatus(route)}</span>
     </li>)}</ul>
    </section>}
    {stage===1&&visitApplicable&&<section id="visita">
     <h3>Visita</h3>
     {order.visitCompletedAt?<p>Concluída em {new Date(order.visitCompletedAt).toLocaleString('pt-BR')}.</p>
      :activeTask==='RECEIVE_SAMPLES'&&<button type="button" className="button" disabled={busy}
       onClick={()=>setConfirmingVisit(true)}>Concluir visita</button>}
    </section>}
    {stage>0&&stage<4&&<section id="amostras">
     <div className="order-section-heading">
      <h3>Amostras vinculadas</h3>
      {showSampleActions&&<div className="order-row-actions">
       {ownCollection&&!organizeCollection&&<button className="button small" disabled={busy} onClick={()=>setLinkingRoute(true)}>Vincular outra rota</button>}
       {(!ownCollection||order.samples.some(sample=>!sample.collectionOrigin))&&<button className="button small" disabled={busy} onClick={()=>setLinkingSample(true)}>Vincular amostra existente</button>}
       {!ownCollection&&order.nextStep!=='REGISTER_SAMPLES'&&<button className="button small" disabled={busy} onClick={()=>setCreatingSample(true)}>Nova amostra</button>}
      </div>}
     </div>
      {showSampleActions&&ownCollection&&order.samples.some(sample=>sample.active!==false&&sample.collectedAt&&!sample.collectionOrigin)&&
       <Link className="text-link" to={base+'/collection-routes?os='+order.id}>Planejar com amostras já cadastradas</Link>}
      {stage===2&&order.pending.reception.length>0&&<p>Use <strong>Registrar recebimento</strong> na linha de cada amostra que chegou ao laboratório.</p>}
      {order.samples.length ? <div className="table-wrap"><table>
       <thead><tr>{showSampleActions&&<th>Selecionar</th>}<th>Código</th><th>Ponto ou origem</th><th>Rota</th><th>{sampleStageColumn}</th><th>Ações</th></tr></thead>
       <tbody>{[...order.samples].sort((a,b)=>(a.collectionOrigin?.route.id??'').localeCompare(b.collectionOrigin?.route.id??'')).map(sample=><tr key={sample.id}>
        {showSampleActions&&<td><input type="checkbox" aria-label={'Selecionar '+sample.identification} checked={selected.includes(sample.id)} disabled={sample.active===false||!sample.collectedAt}
         onChange={event=>{const checked=event.target.checked;setSelected(previous=>checked?[...previous,sample.id]:previous.filter(x=>x!==sample.id))}}/></td>}
        <td>{sample.active!==false&&sample.collectedAt?<Link to={samplePath(sample.id)} state={{ fromServiceOrder: true }}>{sample.identification}</Link>:sample.identification}
         {sample.externalIdentification&&<div>Externa: {sample.externalIdentification}</div>}
        </td>
        <td>{sample.collectionOrigin?.location||sample.collectionPoint||[sample.property,sample.plot,sample.depth].filter(Boolean).join(' · ')||sample.origin||'Não informado'}
         {sample.collectionOrigin?.locality&&<div>{sample.collectionOrigin.locality}</div>}
        </td>
        <td>{sample.collectionOrigin?<Link to={base+'/collection-routes/'+sample.collectionOrigin.route.id+'?os='+order.id}>
         {sample.collectionOrigin.route.name||'Rota de coleta'}</Link>:'—'}</td>
        {stage!==3&&<td>{sampleStatus(sample)}{sample.inspectionReason&&<div>{sample.inspectionReason}</div>}</td>}
        {stage===3&&<td>{sample.analysisResult?'Resultado registrado':sample.analysisStartedAt?'Em análise':
         sample.inspectionDecision==='REJECTED'?'Rejeitada no recebimento':order.pending.analysis.includes(sample.id)?'A iniciar':'—'}</td>}
        <td><div className="order-row-actions">
         {stage!==3&&order.pending.reception.includes(sample.id)&&Boolean(sample.collectedAt)&&<Link className="button small" to={samplePath(sample.id)+'#inspecao'}
          state={{ fromServiceOrder: true }}>Registrar recebimento</Link>}
         {stage!==3&&order.pending.recollection.includes(sample.id)&&<Link className="button small"
          to={samplePath(sample.id)+'#recoleta'} state={{ fromServiceOrder: true }}>Avaliar recoleta</Link>}
         {stage===3&&sample.active!==false&&order.pending.analysis.includes(sample.id)&&<Link className="button small" to={samplePath(sample.id)+'#analise'}
          state={{ fromServiceOrder: true }}>{sample.analysisStartedAt?'Registrar resultado':'Iniciar análise'}</Link>}
         {showSampleActions&&<button className="button small" disabled={busy} aria-label={'Desvincular amostra '+sample.identification}
          onClick={()=>{setDetachError('');setDetaching(sample)}}>Desvincular</button>}
         {showSampleActions&&!sample.collectedAt&&sample.collectionOrigin&&<Link className="button small"
          to={base+'/collection-routes/'+sample.collectionOrigin.route.id+'?os='+order.id}>Abrir rota e etiquetas</Link>}
        </div></td>
       </tr>)}</tbody>
      </table></div> : <p>{ownCollection?'Nenhuma amostra de rota vinculada.':'Nenhuma amostra cadastrada nesta ordem.'}</p>}
      {showSampleActions&&order.samples.length>0&&<button className="button" disabled={!selected.length||busy}
       onClick={()=>setPrintIds(selected)}>Imprimir etiquetas ({selected.length})</button>}
    </section>}
    {stage===4&&<section id="laudos">
     <h3>Criar laudo</h3>
     <p>Use os dados da ordem e das amostras para preparar o formulário de água ou solo.</p>
     <div className="order-row-actions">
      <button type="button" className={order.nextStep==='LINK_REPORT'||earlyReports?'button primary':'button'}
       onClick={()=>setCreatingReport(true)}>Criar laudo a partir da OS</button>
      <Link className="button" to={base+'/reports/new?os='+encodeURIComponent(order.id)}>Criar manualmente ou usar PDF</Link>
     </div>
     <h3>Laudos vinculados</h3>
      <p>Você pode vincular um rascunho e acompanhar a revisão aqui. A OS só fica concluída depois que todos os laudos vinculados forem emitidos com assinatura verificada e as etapas de visita e amostras estiverem resolvidas.</p>
      {order.reports.length ? <div className="table-wrap"><table>
       <thead><tr><th>Laudo</th><th>Situação</th><th>Ações</th></tr></thead>
       <tbody>{order.reports.map(report=><tr key={report.id}>
        <td>{report.identification}</td>
        <td>{report.stage==='ISSUED'&&report.signatureVerified?'Emitido e assinado':reportLabels[report.stage]}</td>
        <td><Link className="button small" to={reportPath(report.id)}>Abrir laudo</Link></td>
       </tr>)}</tbody>
      </table></div> : <p>Nenhum laudo vinculado.</p>}
      <AttachRecord kind="reports" laboratoryId={laboratoryId} busy={busy}
       linkedIds={order.reports.map(report=>report.id)} onAttach={reportId=>void update(()=>ordersService.attach(id,'reports',reportId,laboratoryId))}/>
    </section>}
   </div>
   <div className="form-footer order-stage-footer">
    <button type="button" className="button" disabled={stage===0||busy} onClick={()=>goToStage(earlyReports?currentStage:stage-1)}>
     <ArrowLeft size={16}/>Voltar
    </button>
    <span aria-live="polite">Etapa {stage+1} de {orderStages.length} · {orderStages[stage]}</span>
    {stage<orderStages.length-1&&<button type="button" className={atCurrentStage?"button":"button primary"} disabled={busy||atCurrentStage} onClick={()=>goToStage(stage+1)}>
     Continuar<ArrowRight size={16}/>
    </button>}
   </div>
   </Panel>
   {order.samples.some(sample => sample.active !== false && sample.collectedAt && isPigmentSample(sample.type)) &&
    <PigmentAnalysis orderId={order.id} laboratoryId={laboratoryId} samplePath={id => samplePath(id) + '#pigmentos'}/>}
   {currentStage<4&&!earlyReports&&order.samples.some(sample=>sample.inspectionDecision&&sample.inspectionDecision!=='REJECTED')&&
    <button type="button" className="button" onClick={()=>goToStage(4)}>Preparar laudo</button>}
  </>}
  {order&&creatingReport&&<OrderReportSamples order={order} base={base} onClose={()=>setCreatingReport(false)}/>}
  {order&&(linkingRoute||initialRouteId)&&<OrderRouteSamples laboratoryId={laboratoryId} initialRouteId={initialRouteId}
   onClose={closeRouteLink} onLink={async(routeId,sampleIds)=>{
    await collectionRoutesService.linkOrder(routeId,id,sampleIds,laboratoryId)
    setOrder(await ordersService.detail(id,laboratoryId))
    setReviewedStage(stage)
   }}/>}
  {order&&linkingSample&&<Modal title="Vincular amostra existente" onClose={()=>{if(!busy)setLinkingSample(false)}}>
   <AttachRecord kind="samples" laboratoryId={laboratoryId} busy={busy}
    linkedIds={order.samples.map(sample=>sample.id)} onAttach={async sampleId=>{
     if(await update(()=>ordersService.attach(id,'samples',sampleId,laboratoryId)))setLinkingSample(false)
    }}/>
   {error&&<p role="alert" className="error">{error}</p>}
  </Modal>}
  {confirmingVisit&&<Modal title="Concluir visita" onClose={()=>{if(!busy)setConfirmingVisit(false)}}>
   <p>Confirme que o atendimento foi encerrado. O recebimento é registrado por amostra na chegada ao laboratório. A ordem fica pendente enquanto houver amostras a processar ou laudos a emitir e assinar.</p>
   {error&&<p role="alert" className="error">{error}</p>}
   <div className="modal-actions">
    <button className="button" disabled={busy} onClick={()=>setConfirmingVisit(false)}>Cancelar</button>
    <button className="button primary" disabled={busy} onClick={async()=>{
     if(await update(()=>ordersService.complete(id,laboratoryId)))setConfirmingVisit(false)
    }}>Confirmar conclusão da visita</button>
   </div>
  </Modal>}
  {detaching&&<Modal title="Desvincular amostra" onClose={()=>{if(!busy)setDetaching(undefined)}}>
   <p>Remover o vínculo da amostra <strong>{detaching.identification}</strong> com a OS? O cadastro e a inspeção da amostra serão preservados.</p>
   {detachError&&<p role="alert" className="error">{detachError}</p>}
   <div className="modal-actions">
    <button className="button" disabled={busy} onClick={()=>setDetaching(undefined)}>Cancelar</button>
    <button className="button primary" disabled={busy} onClick={()=>void detachSample(detaching.id)}>Confirmar desvínculo</button>
   </div>
  </Modal>}
  {order&&creatingSample&&<SampleForm orderNumber={order.number}
   onClose={()=>setCreatingSample(false)}
   onSave={async fields=>{
    const sample=await samplesService.create(fields,laboratoryId,id)
    setReviewedStage(stage)
    setOrder(current=>current&&{
     ...current,
     samples:[...current.samples,sample].sort((first,second)=>first.identification.localeCompare(second.identification)),
     pending:{...current.pending,reception:[...current.pending.reception,sample.id]},
     nextStep:current.visitCompletedAt||current.sampleOrigin==='EXTERNAL_DELIVERY'?'RECEIVE_SAMPLES':'COMPLETE_VISIT',
    })
   }}/>}
  {printIds&&<SampleLabels ids={printIds} laboratoryId={laboratoryId} onClose={()=>setPrintIds(undefined)}/>}
 </>
}

function routeStatus(route:OrderCollectionRoute) {
 return !route.dispatchedAt?'Aguardando despacho':route.executionPending?'Em coleta':'Execução registrada'
}

function sampleStatus(sample:OrderSample) {
 if(sample.active===false)return 'Arquivada'
 if(sample.inspectionDecision)return inspectionLabels[sample.inspectionDecision]
 if(sample.collectionOrigin?.outcome===null&&!sample.fieldCollection)return 'Prevista'
 if(sample.collectionOrigin?.outcome==='NOT_COLLECTED'||!sample.collectedAt)return 'Não coletada'
 return 'Aguardando recebimento'
}

function OrderNextAction({order,nextStep,pendingRoute,base,canReview,busy,onCompleteVisit,onCreateSample,onLinkRoute}:{
 order:ServiceOrderDetail; nextStep:OrderNextStep; pendingRoute?:OrderCollectionRoute
 base:string; canReview:boolean; busy:boolean; onCompleteVisit:()=>void; onCreateSample:()=>void; onLinkRoute:()=>void
}) {
 const {pending}=order
 const sampleId=nextStep==='RECEIVE_SAMPLES'?pending.reception[0]:nextStep==='ANALYZE_SAMPLES'?pending.analysis[0]
  :nextStep==='REVIEW_RECOLLECTION'?pending.recollection[0]:undefined
 const sampleAction=nextStep==='RECEIVE_SAMPLES'?{hash:'#inspecao',label:'Registrar recebimento'}
  :nextStep==='ANALYZE_SAMPLES'?{hash:'#analise',label:'Abrir análise da amostra'}
  :{hash:'#recoleta',label:'Avaliar recoleta'}
 const newFieldRoute=nextStep==='REGISTER_SAMPLES'&&order.sampleOrigin==='OWN_COLLECTION'
 const report=order.reports.find(report=>
  nextStep==='PREPARE_REPORT'?report.stage==='DRAFT':
  nextStep==='REVIEW_REPORT'?report.stage==='AWAITING_VALIDATION':
  nextStep==='ISSUE_REPORT'&&(report.stage==='VALIDATED'||report.stage==='ISSUED'&&!report.signatureVerified))
 const visit=nextStep==='COMPLETE_VISIT'
 const analystReview=nextStep==='REVIEW_REPORT'&&!canReview
 return <section className="order-next-action">
  <h3>{nextStep==='COMPLETED'?'Ordem concluída':'Próxima ação'}</h3>
  {newFieldRoute ? <>
   <h4>Organizar coleta própria</h4>
   <p>Se a coleta já estiver no Cronograma, selecione a rota e vincule apenas as amostras deste atendimento.</p>
   <div className="order-row-actions">
    <button type="button" className="button primary" disabled={busy} onClick={onLinkRoute}>Vincular amostras de rota</button>
    <Link className="button" to={base+'/collection-routes?campo=1&os='+order.id}>Planejar nova coleta</Link>
   </div>
  </> : pendingRoute ? <>
   <p>{pendingRoute.name||'Rota de coleta'} · {date(pendingRoute.plannedDate)} · {pendingRoute.collector} · {routeStatus(pendingRoute)}</p>
   <Link className="button primary" to={base+'/collection-routes/'+pendingRoute.id+'?os='+order.id}>Abrir rota</Link>
  </> : nextStep==='COMPLETED' ? <p>Amostras processadas e laudos assinados.</p> : <>
   <p><strong>{stepLabels[nextStep]}</strong></p>
   <p>{{
    REGISTER_SAMPLES: order.sampleOrigin==='EXTERNAL_DELIVERY'?'Cadastre o material entregue neste atendimento.':'Cadastre uma amostra ou vincule um cadastro existente.',
    COMPLETE_VISIT: 'Após encerrar o atendimento, registre a conclusão da visita para seguir com as pendências da OS.',
    RECEIVE_SAMPLES: `${pending.reception.length} amostra(s) aguardando conferência e decisão de recebimento.`,
    REVIEW_RECOLLECTION: 'Abra a amostra rejeitada para conferir o motivo e programar a recoleta.',
    ANALYZE_SAMPLES: `${pending.analysis.length} amostra(s) com resultado pendente.`,
    LINK_REPORT: 'Crie um laudo para esta OS ou vincule um rascunho existente abaixo.',
    PREPARE_REPORT: 'Abra o rascunho, confira os dados e envie-o para revisão.',
    REVIEW_REPORT: analystReview?'Aguardando revisão por um ADMIN.':'Abra o laudo para revisar e validar.',
    ISSUE_REPORT: 'Abra o laudo para conferir a emissão e a assinatura.',
   }[nextStep]}</p>
   {visit ? <button className="button primary" disabled={busy} onClick={onCompleteVisit}>Concluir visita</button> :
    nextStep==='REGISTER_SAMPLES' ? <button className="button primary" disabled={busy} onClick={onCreateSample}>Cadastrar amostra</button> :
    sampleId ? <Link className="button primary" state={{fromServiceOrder:true}}
     to={base+'/samples/'+sampleId+sampleAction.hash}>{sampleAction.label}</Link> :
    report&&!analystReview ? <Link className="button primary" to={base+'/reports/'+report.id}>{stepLabels[nextStep]}</Link> : null}
  </>}
 </section>
}

function AttachRecord({kind,laboratoryId,busy,linkedIds,onAttach}:{
 kind:'samples'|'reports'; laboratoryId?:string; busy:boolean; linkedIds:string[]; onAttach:(id:string)=>void
}) {
 const [input,setInput]=useState('')
 const [query,setQuery]=useState<string>()
 const [options,setOptions]=useState<{id:string;identification?:string;reportStatus?:string}[]>()
 const [error,setError]=useState('')
 useEffect(()=>{
  if(query===undefined)return
  let active=true
  const promise=kind==='samples'
   ? samplesService.list(laboratoryId).then(rows=>rows.filter(sample=>!sample.serviceOrderId&&sample.identification.toLowerCase().includes(query.toLowerCase())))
   : reportsService.list({search:query,perPage:20},laboratoryId||'').then(page=>page.reports.filter(report=>!report.serviceOrderId).map(report=>({
    ...report,
    reportStatus: report.status==='ASSINADO'&&report.signatureStatus==='VERIFIED'?'Emitido e assinado':
     report.status==='RASCUNHO'?reportLabels.DRAFT:
     report.status==='AGUARDANDO_VALIDACAO'?reportLabels.AWAITING_VALIDATION:reportLabels.VALIDATED,
   })))
  promise.then(rows=>{if(active)setOptions(rows)}).catch(error=>{if(active)setError(error.message)})
  return()=>{active=false}
 },[kind,laboratoryId,query])
 const available=options?.filter(row=>!linkedIds.includes(row.id))
 return <>
  <form className="filters" onSubmit={event=>{event.preventDefault();const next=input.trim();if(next!==query){setOptions(undefined);setError('');setQuery(next)}}}>
   <SearchBox value={input} onChange={setInput} placeholder={kind==='samples'?'Buscar amostra para vincular':'Buscar laudo para vincular'}/>
   <button className="button">Buscar</button>
  </form>
  {error&&<p role="alert" className="error">{error}</p>}
  {query!==undefined&&!available&&!error&&<p role="status">Buscando…</p>}
  {available&&(!available.length?<p>Nenhum registro disponível para vincular.</p>:<ul>
   {available.map(row=><li key={row.id}>{row.identification||row.id} {row.reportStatus&&<Badge>{row.reportStatus}</Badge>} <button className="button small" disabled={busy} onClick={()=>onAttach(row.id)}>Vincular</button></li>)}
  </ul>)}
 </>
}
