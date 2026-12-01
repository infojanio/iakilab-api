import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight } from 'lucide-react'
import './service-orders.css'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Badge, Heading, Modal, Panel, SearchBox, usePaths } from '../components/common'
import { SampleForm } from '../components/SampleForm'
import { date } from '../data/demo'
import type { ClientDTO, SampleDTO } from '../types/report'
import { ApiError } from '../services/api'
import { SampleLabels } from '../components/SampleLabels'
import { inspectionLabels } from '../components/SampleInspection'
import { useAuth } from '../context/AuthContext'
import { clientsService, samplesService } from '../services/resources'
import { reportsService } from '../services/reports'
import { ordersService, sampleOriginLabels, type SampleOrigin, type ServiceOrderSummary, type ServiceOrderDetail, type OrderNextStep, type OrderReport } from '../services/service-orders'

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
 const navigate=useNavigate()
 const [orders,setOrders]=useState<ServiceOrderSummary[]>()
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const [creatingOrder,setCreatingOrder]=useState(false)
 const [status,setStatus]=useState('all')
 const [listError,setListError]=useState('')
 const [recipient,setRecipient]=useState<'client'|'unit'>('client')
 const [clients,setClients]=useState<ClientDTO[]>()
 const [clientError,setClientError]=useState('')
 const [clientRetry,setClientRetry]=useState(0)
 useEffect(()=>{
  let active=true
  ordersService.list(laboratoryId).then(value=>{if(active)setOrders(value)})
   .catch(error=>{if(active)setListError(error.message)})
  return()=>{active=false}
 },[laboratoryId])
 useEffect(()=>{
  let active=true
  clientsService.list(laboratoryId).then(value=>{if(active)setClients(value)})
   .catch(error=>{if(active)setClientError(error.message)})
  return()=>{active=false}
 },[laboratoryId,clientRetry])
 async function create(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(busy)return
  setError('')
  setBusy(true)
  const form = new FormData(event.currentTarget)
  const value = (name: string) => String(form.get(name) ?? '').trim()
  try {
   const order = await ordersService.create({
    ...(recipient==='client' ? { clientId: value('clientId') } : { internalUnit: value('internalUnit') }),
    requestedService: value('requestedService'),
    sampleOrigin: value('sampleOrigin') as SampleOrigin,
    deliveryDueDate: value('deliveryDueDate') || undefined,
   },laboratoryId)
   navigate(base+'/service-orders/'+order.id)
  } catch(error) {
   setError(error instanceof ApiError && error.status===409
    ? 'Houve um conflito ao criar a ordem. Tente novamente.'
    : error instanceof Error ? error.message : 'Não foi possível criar a OS.')
  } finally { setBusy(false) }
 }
 const visible=orders?.filter(order=>status==='all'||(order.nextStep==='COMPLETED')===(status==='completed'))
 return <>
  <Heading title="Ordens de serviço" description="Acompanhe a situação e a próxima tarefa de cada ordem."
   action={<button className="button primary" onClick={()=>{setError('');setRecipient('client');setCreatingOrder(true)}}>Nova OS</button>}/>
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
       <div><dt>Visita</dt><dd>{order.visitCompletedAt?'Encerrada':'Em aberto'}</dd></div>
       {order.nextStep!=='COMPLETED'&&<div className="order-list-next"><dt>Próxima tarefa</dt><dd>{stepLabels[order.nextStep]}</dd></div>}
      </dl>
      <Link className="button small order-details-link" aria-label={'Ver detalhes da OS '+order.number} to={base+'/service-orders/'+order.id}>
       Ver detalhes <ArrowRight size={16} aria-hidden="true"/>
      </Link>
     </li>)}
    </ul> : <p>{orders?.length?'Nenhuma ordem nesta situação.':'Nenhuma ordem de serviço cadastrada.'}</p>}
  </Panel>
  {creatingOrder&&<Modal title="Nova ordem de serviço" onClose={()=>{if(!busy)setCreatingOrder(false)}}>
   <form className="report-form" onSubmit={create}>
    <fieldset disabled={busy}>
     <div className="form-grid">
      <label className="field">Atendimento
       <select value={recipient} onChange={event=>setRecipient(event.target.value==='unit'?'unit':'client')}>
        <option value="client">Cliente cadastrado</option>
        <option value="unit">Unidade interna</option>
       </select>
      </label>
      {recipient==='client' ? <label className="field">Cliente
       <select name="clientId" required disabled={!clients?.length} defaultValue="">
        <option value="">{clients?.length ? 'Selecione' : clients ? 'Nenhum cliente cadastrado' : clientError ? 'Clientes indisponíveis' : 'Carregando clientes…'}</option>
        {clients?.map(client=><option key={client.id} value={client.id}>{client.name}{client.document&&' · '+client.document}</option>)}
       </select>
      </label> : <label className="field">Unidade interna<input name="internalUnit" required maxLength={200}/></label>}
      <label className="field">Serviço solicitado<input name="requestedService" required maxLength={200}/></label>
      <label className="field">Origem das amostras
       <select name="sampleOrigin" required defaultValue="">
        <option value="">Selecione</option>
        {Object.entries(sampleOriginLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
       </select>
      </label>
      <label className="field">Prazo acordado<input name="deliveryDueDate" type="date"/></label>
     </div>
     {recipient==='client'&&clientError&&<p role="alert" className="error">{clientError}{' '}
      <button className="text-button" type="button" onClick={()=>{setClientError('');setClientRetry(value=>value+1)}}>Tentar novamente</button>
     </p>}
     <button className="button primary" disabled={busy||(recipient==='client'&&!clients?.length)}>Criar OS</button>
    </fieldset>
   </form>
   {error&&<p role="alert" className="error">{error}</p>}
  </Modal>}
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
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const [creatingSample,setCreatingSample]=useState(false)
 const [selected,setSelected]=useState<string[]>([])
 const [printIds,setPrintIds]=useState<string[]>()
 const [confirmingVisit,setConfirmingVisit]=useState(false)
 const [detaching,setDetaching]=useState<SampleDTO>()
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
  try{setOrder(await operation());return true}
  catch(error){setError(error instanceof Error ? error.message : 'Não foi possível atualizar a OS.')}
  finally{setBusy(false)}
 }
 const samplePath=(sampleId:string)=>base+'/samples/'+sampleId
 const reportPath=(reportId:string)=>base+'/reports/'+reportId

 async function detachSample(sampleId:string) {
  if(busy)return
  setBusy(true)
  setDetachError('')
  try {
   setOrder(await ordersService.detachSample(id,sampleId,laboratoryId))
   setSelected(current=>current.filter(selectedId=>selectedId!==sampleId))
   setDetaching(undefined)
  } catch(error) {
   setDetachError(error instanceof Error ? error.message : 'Não foi possível desvincular a amostra.')
  } finally { setBusy(false) }
 }

 return <>
  <Link className="back-link" to={base+'/service-orders'}>Voltar às ordens de serviço</Link>
  <Heading title={order?'OS '+order.number:'Ordem de serviço'} description="Situação da visita e pendências da ordem."/>
  {error&&!confirmingVisit&&<p role="alert" className="error">{error}</p>}
  {!order ? (!error&&<p role="status">Carregando ordem…</p>) : <>
   <OrderNextAction order={order} base={base} canReview={canReview} busy={busy} onCompleteVisit={()=>setConfirmingVisit(true)} onCreateSample={()=>setCreatingSample(true)}/>
   <Panel title="Dados do atendimento">
    <dl>
     <dt>{order.internalUnit?'Unidade interna':'Cliente'}</dt><dd>{order.internalUnit||order.client?.name||'Não informado'}</dd>
     <dt>Serviço solicitado</dt><dd>{order.requestedService||'Não informado'}</dd>
     <dt>Origem das amostras</dt><dd>{order.sampleOrigin?sampleOriginLabels[order.sampleOrigin]:'Não informado'}</dd>
     <dt>Prazo acordado</dt><dd>{order.deliveryDueDate?date(order.deliveryDueDate):'Não informado'}</dd>
    </dl>
   </Panel>
   {!!order.collectionRoutes?.length&&<Panel title="Rotas de coleta">
    <ul>{order.collectionRoutes.map(route=><li key={route.id}>
     <Link to={base+'/collection-routes/'+route.id}>{route.name||date(route.plannedDate)} · {route.collector}</Link>
    </li>)}</ul>
   </Panel>}
   {order.sampleOrigin==='OWN_COLLECTION'&&<Link className="text-link" to={base+'/collection-routes?os='+order.id}>Planejar com amostras já cadastradas</Link>}
   <div id="visita">
    <Panel title="Visita">
     <p>{order.visitCompletedAt?'Visita concluída em '+new Date(order.visitCompletedAt).toLocaleString('pt-BR')
      :'Marque a visita como concluída ao encerrar o atendimento. O recebimento das amostras acontece no laboratório.'}</p>
    </Panel>
   </div>
   <div id="amostras">
    <Panel title="Amostras vinculadas" action={order.nextStep!=='REGISTER_SAMPLES'||order.sampleOrigin==='OWN_COLLECTION'?<button className="button" disabled={busy}
     onClick={()=>setCreatingSample(true)}>Nova amostra</button>:undefined}>
     {order.pending.reception.length>0&&<p>Use <strong>Registrar recebimento</strong> na linha de cada amostra que chegou ao laboratório.</p>}
     {order.samples.length ? <div className="table-wrap"><table>
      <thead><tr><th>Selecionar</th><th>Código</th><th>Local da coleta</th><th>Recebimento</th><th>Análise</th><th>Ações</th></tr></thead>
      <tbody>{order.samples.map(sample=><tr key={sample.id}>
       <td><input type="checkbox" aria-label={'Selecionar '+sample.identification} checked={selected.includes(sample.id)} disabled={sample.active===false}
        onChange={event=>{const checked=event.target.checked;setSelected(previous=>checked?[...previous,sample.id]:previous.filter(x=>x!==sample.id))}}/></td>
       <td>{sample.active===false?sample.identification+' (arquivada)':<Link to={samplePath(sample.id)} state={{ fromServiceOrder: true }}>{sample.identification}</Link>}</td>
       <td>{sample.collectionPoint || [sample.property, sample.plot, sample.depth].filter(Boolean).join(' · ') || 'Não informado'}{sample.collectionOrigin&&<div><Link to={base+'/collection-routes/'+sample.collectionOrigin.route.id}>{sample.collectionOrigin.route.name||'Rota de coleta'}{sample.collectionOrigin.locality&&' · '+sample.collectionOrigin.locality}</Link></div>}</td>
       <td>{sample.inspectionDecision ? inspectionLabels[sample.inspectionDecision] : sample.active===false?'Sem inspeção registrada':'Aguardando recebimento'}
        {sample.inspectionReason&&<div>{sample.inspectionReason}</div>}</td>
       <td>{sample.analysisResult?'Resultado registrado':sample.analysisStartedAt?'Em análise':
        sample.inspectionDecision==='REJECTED'?'Avaliar recoleta':order.pending.analysis.includes(sample.id)?'A iniciar':'—'}</td>
       <td><div className="order-row-actions">
        {sample.active!==false&&!sample.inspectionDecision&&<Link className="button small" to={samplePath(sample.id)+'#inspecao'}
         state={{ fromServiceOrder: true }}>Registrar recebimento</Link>}
        {sample.active!==false&&order.pending.analysis.includes(sample.id)&&<Link className="button small" to={samplePath(sample.id)+'#analise'}
         state={{ fromServiceOrder: true }}>{sample.analysisStartedAt?'Registrar resultado':'Iniciar análise'}</Link>}
        <button className="button small" disabled={busy} aria-label={'Desvincular amostra '+sample.identification}
         onClick={()=>{setDetachError('');setDetaching(sample)}}>Desvincular</button>
       </div></td>
      </tr>)}</tbody>
     </table></div> : <p>Nenhuma amostra vinculada.</p>}
     {order.samples.length>0&&<button className="button" disabled={!selected.length||busy}
      onClick={()=>setPrintIds(selected)}>Imprimir etiquetas ({selected.length})</button>}
     <AttachRecord kind="samples" laboratoryId={laboratoryId} busy={busy}
      key={order.samples.map(sample=>sample.id).join(',')}
      linkedIds={order.samples.map(sample=>sample.id)} onAttach={sampleId=>void update(()=>ordersService.attach(id,'samples',sampleId,laboratoryId))}/>
    </Panel>
   </div>
   <div id="laudos">
    <Panel title="Laudos vinculados">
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
    </Panel>
   </div>
  </>}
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
    setOrder(current=>current&&{
     ...current,
     samples:[...current.samples,sample].sort((first,second)=>first.identification.localeCompare(second.identification)),
     pending:{...current.pending,reception:[...current.pending.reception,sample.id]},
     nextStep:current.visitCompletedAt?'RECEIVE_SAMPLES':'COMPLETE_VISIT',
    })
   }}/>}
  {printIds&&<SampleLabels ids={printIds} laboratoryId={laboratoryId} onClose={()=>setPrintIds(undefined)}/>}
 </>
}

function OrderNextAction({order,base,canReview,busy,onCompleteVisit,onCreateSample}:{
 order:ServiceOrderDetail; base:string; canReview:boolean; busy:boolean; onCompleteVisit:()=>void; onCreateSample:()=>void
}) {
 const {nextStep,pending}=order
 const pendingRoute=order.collectionRoutes?.find(route=>route.executionPending||route.dispatchedAt===null)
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
 return <Panel title={nextStep==='COMPLETED'?'Ordem concluída':'Próxima tarefa'} action={pendingRoute&&nextStep!=='COMPLETED'?<Badge>{pendingRoute.dispatchedAt?'Em coleta':'Aguardando despacho'}</Badge>:<OrderStatus step={nextStep}/>}>
  <ul className="order-progress" aria-label="Etapas da ordem">
   <li><strong>Visita</strong><span>{order.visitCompletedAt?'Encerrada':'Em aberto'}</span></li>
   <li><strong>Amostras</strong><span>{[
    pending.reception.length&&`${pending.reception.length} para receber`,
    pending.analysis.length&&`${pending.analysis.length} em fila de análise`,
    pending.recollection.length&&`${pending.recollection.length} para avaliar recoleta`,
   ].filter(Boolean).join(' · ')||(order.samples.some(sample=>sample.active!==false)?'Processadas':'Sem amostras ativas')}</span></li>
   <li><strong>Laudos</strong><span>{order.reports.length
    ? `${order.reports.filter(report=>report.stage==='ISSUED'&&report.signatureVerified).length} de ${order.reports.length} emitidos e assinados`
    : 'Sem laudos vinculados'}</span></li>
  </ul>
  {pendingRoute&&nextStep!=='COMPLETED' ? <>
   <p>{pendingRoute.dispatchedAt?'Há pontos com execução pendente nesta rota.':'A rota planejada ainda aguarda despacho.'}</p>
   <Link className="button primary" to={base+'/collection-routes/'+pendingRoute.id+'?os='+order.id}>
    {pendingRoute.dispatchedAt?'Abrir coleta em campo':'Abrir despacho da rota'}
   </Link>
  </> : nextStep==='COMPLETED' ? <p>Visita concluída, amostras processadas e laudos assinados.</p> : <>
   <p><strong>{stepLabels[nextStep]}</strong></p>
   <p>{{
    REGISTER_SAMPLES: newFieldRoute?'Planeje a rota e vincule as amostras depois da coleta.':'Cadastre uma amostra nesta OS ou vincule um cadastro existente.',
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
    newFieldRoute ? <Link className="button primary" to={base+'/collection-routes?campo=1&os='+order.id}>Planejar coleta</Link> :
    nextStep==='REGISTER_SAMPLES' ? <button className="button primary" disabled={busy} onClick={onCreateSample}>Cadastrar amostra</button> :
    sampleId ? <Link className="button primary" state={{fromServiceOrder:true}}
     to={base+'/samples/'+sampleId+sampleAction.hash}>{sampleAction.label}</Link> :
    nextStep==='LINK_REPORT' ? <Link className="button primary" to={base+'/reports/new?os='+order.id}>Criar laudo</Link> :
    report&&!analystReview ? <Link className="button primary" to={base+'/reports/'+report.id}>{stepLabels[nextStep]}</Link> : null}
  </>}
 </Panel>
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
