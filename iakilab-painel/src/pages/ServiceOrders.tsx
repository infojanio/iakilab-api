import { PlanningOption, usePlanningOptions } from '../components/PlanningOption'
import { OperationalOrder } from '../components/OperationalOrder'
import { useEffect, useState, type FormEvent } from 'react'
import './service-orders.css'
import {benchService,type BenchView} from '../services/bench'
import {orderSheetOptions} from '../services/analysis-setup'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Badge, Heading, Panel, SearchBox, usePaths } from '../components/common'
import { date } from '../data/demo'
import type { ClientDTO } from '../types/report'
import { ApiError } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { clientsService } from '../services/resources'
import { ordersService, sampleOriginLabels, type SampleOrigin, type ServiceOrderSummary } from '../services/service-orders'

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
 const [search,setSearch]=useState('')
 const [listError,setListError]=useState('')
 useEffect(()=>{
  let active=true
  ordersService.list(laboratoryId).then(value=>{if(active)setOrders(value)})
   .catch(error=>{if(active)setListError(error.message)})
  return()=>{active=false}
 },[laboratoryId])
 const query=search.trim().toLocaleLowerCase('pt-BR')
 const visible=orders?.filter(order=>(status==='all'||(order.nextStep==='COMPLETED')===(status==='completed')) &&
  [order.number,order.client?.name,order.internalUnit,order.requestedService].some(value=>value?.toLocaleLowerCase('pt-BR').includes(query)))
 return <>
  <Heading title="Ordens de serviço" description="Acompanhe a situação de cada ordem."
   action={<Link className="button primary" to={base+'/service-orders/new'}>Nova OS</Link>}/>
  <Panel title="Ordens cadastradas">
   <SearchBox value={search} onChange={setSearch} placeholder="Buscar por OS, cliente, unidade ou serviço"/>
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
       <Badge tone={order.nextStep==='COMPLETED'?'assinado':'aguardando_validacao'}>{order.nextStep==='COMPLETED'?'Encerrada':'Em andamento'}</Badge>
      </div>
      {order.requestedService&&<p>{order.requestedService}</p>}
      <dl className="order-list-info">
       <div><dt>Prazo acordado</dt><dd>{order.deliveryDueDate?date(order.deliveryDueDate):'Sem prazo'}</dd></div>
       <div><dt>Visita</dt><dd>{order.visitCompletedAt?'Encerrada':order.sampleOrigin==='EXTERNAL_DELIVERY'?'Não se aplica':'Em aberto'}</dd></div>
      </dl>
      <Link className="button small order-details-link" aria-label={'Ver detalhes da OS '+order.number} to={base+'/service-orders/'+order.id}>
       Ver detalhes <ArrowRight size={16} aria-hidden="true"/>
      </Link>
     </li>)}
    </ul> : <p>{orders?.length?'Nenhuma ordem nesta situação.':'Nenhuma ordem de serviço cadastrada.'}</p>}
  </Panel>
 </>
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
 const [recipient,setRecipient]=useState<'client'|'unit'>('client')
 const [clientId,setClientId]=useState('')
 const [internalUnit,setInternalUnit]=useState('')
 const [requestedService,setRequestedService]=useState('')
 const [catalog,setCatalog]=useState<BenchView>()
 const [contractedPackageId,choosePackage]=useState('')
 const [catalogError,setCatalogError]=useState(false)
 useEffect(()=>{
   let active=true
   benchService(laboratoryId).get().then(value=>{if(active)setCatalog(value)}).catch(()=>{if(active)setCatalogError(true)})
   return ()=>{active=false}
 },[laboratoryId])
 const sheets=orderSheetOptions(catalog?.packages??[],catalog?.methods??[],requestedService,
   new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}))
 const suggested=sheets.filter(row=>row.suggested)
 const contracted=catalog?.packages.find(p=>p.id===contractedPackageId)
 const {services}=usePlanningOptions(laboratoryId)
 const [sampleOrigin,setSampleOrigin]=useState<SampleOrigin|''>('')
 const [deliveryDueDate,setDeliveryDueDate]=useState('')
 const [clients,setClients]=useState<ClientDTO[]>()
 const [clientError,setClientError]=useState('')
 const [clientRetry,setClientRetry]=useState(0)
 const [errors,setErrors]=useState<Record<string,string>>({})
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)

 useEffect(()=>{
  let active=true
  setClientError('')
  clientsService.list(laboratoryId).then(value=>{if(active)setClients(value)})
   .catch(error=>{if(active)setClientError(error.message)})
  return()=>{active=false}
 },[laboratoryId,clientRetry])

 async function submit(event:FormEvent<HTMLFormElement>) {
  event.preventDefault()
  if(busy)return
  const validation:Record<string,string>={}
  if(recipient==='client'&&!clients?.some(row=>row.id===clientId))validation.clientId='Selecione um cliente cadastrado.'
  if(recipient==='unit'&&!internalUnit.trim())validation.internalUnit='Informe a unidade interna.'
  if(!requestedService.trim())validation.requestedService='Informe o serviço solicitado.'
  if(!sampleOrigin)validation.sampleOrigin='Selecione a origem das amostras.'
  setErrors(validation)
  setError('')
  if(Object.keys(validation).length||!sampleOrigin)return
  setBusy(true)
  try {
   const order=await ordersService.create({
    ...(recipient==='client'?{clientId}:{internalUnit:internalUnit.trim()}),
    contractedPackageId:contractedPackageId||undefined,requestedService:requestedService.trim(),sampleOrigin,deliveryDueDate:deliveryDueDate||undefined,
   },laboratoryId)
   navigate(base+'/service-orders/'+order.id+'#proxima-acao',{replace:true})
  } catch(error) {
   if(error instanceof ApiError && error.status===404 && recipient==='client'){
    setErrors({clientId:'O cliente selecionado está indisponível. Atualize a lista e selecione outro.'})
    setClientRetry(value=>value+1)
   }else setError(error instanceof Error ? error.message : 'Não foi possível criar a OS.')
  } finally { setBusy(false) }
 }
 const fieldError=(name:string)=>errors[name]&&<small className="error" id={'os-error-'+name} role="alert">{errors[name]}</small>
 const validity=(name:string)=>({'aria-invalid':Boolean(errors[name]),'aria-describedby':errors[name]?'os-error-'+name:undefined})
 return <>
  <Link className="button order-back-button" to={base+'/service-orders'}>
   <ArrowLeft size={17} aria-hidden="true"/>Voltar às ordens de serviço
  </Link>
  <Heading title="Novo atendimento" description="Abra uma ordem de serviço e continue para o planejamento ou recebimento."/>
  <Panel title="Dados do atendimento">
   <form noValidate className="report-form order-create-form" onSubmit={submit}>
    <fieldset disabled={busy}><div className="form-grid">
     <label className="field">Atendimento
      <select value={recipient} onChange={event=>setRecipient(event.target.value==='unit'?'unit':'client')}>
       <option value="client">Cliente cadastrado</option><option value="unit">Unidade interna</option>
      </select>
     </label>
     {recipient==='client'?<div>
      <label className="field">Cliente *
       <select name="clientId" required disabled={!clients?.length} value={clientId} {...validity('clientId')} onChange={event=>setClientId(event.target.value)}>
        <option value="">{clients?.length?'Selecione':clients?'Nenhum cliente cadastrado':clientError?'Clientes indisponíveis':'Carregando clientes…'}</option>
        {clients?.map(client=><option key={client.id} value={client.id}>{client.name}{client.document&&' · '+client.document}</option>)}
       </select>
       {fieldError('clientId')}
      </label>
      {clientError&&<p className="error" role="alert">{clientError} <button className="text-button" type="button" onClick={()=>setClientRetry(value=>value+1)}>Tentar novamente</button></p>}
     </div>:<label className="field">Unidade interna *
      <input required maxLength={200} value={internalUnit} {...validity('internalUnit')} onChange={event=>setInternalUnit(event.target.value)}/>
      {fieldError('internalUnit')}
     </label>}
     <div>
      <PlanningOption label="Serviço solicitado *"  options={[...new Set([...services,...sheets.filter(row=>row.ready).map(row=>row.pack.definition.name)])]} value={requestedService}
       onChange={setRequestedService} invalid={validity('requestedService')['aria-invalid']}
       describedBy={validity('requestedService')['aria-describedby']}/>
      {fieldError('requestedService')}
     </div>
     <div>
      <label className="field">Ficha contratada (opcional)
       <select value={contractedPackageId} onChange={e=>{
         choosePackage(e.target.value)
         const pack=catalog?.packages.find(p=>p.id===e.target.value)
         if(!requestedService||requestedService===contracted?.definition.name)setRequestedService(pack?.definition.name||'')
       }}>
        <option value="">Planejar na bancada</option>
        {sheets.map(({pack,ready,suggested,total})=>
          <option key={pack.id} value={pack.id} disabled={!ready}>
            {suggested?'Sugerida · ':''}{pack.definition.name} · v{pack.version} · {total} parâmetros{!ready?' · conferir configuração':''}
          </option>)}
       </select>
      </label>
      {suggested.length>0&&!contracted&&<small role="status">
        {suggested.length===1?'Ficha sugerida pelo serviço · '+suggested[0].pack.definition.name:suggested.length+' fichas sugeridas no início da lista.'}
        {' '}Confira o escopo antes de escolher.
      </small>}
      {contracted&&requestedService.trim()&&!suggested.some(row=>row.pack.id===contracted.id)&&
        <small role="status">Confira se a ficha escolhida corresponde ao serviço informado.</small>}
      {catalogError&&<small>Catálogo indisponível. Você pode planejar após a abertura da OS.</small>}
      {contracted&&<details open><summary>{contracted.definition.source} · v{contracted.version}</summary>
        {contracted.definition.items.map(item=><p key={item.methodId}>{item.name} · {item.parameters.map(p=>
          (catalog?.methods.find(m=>m.id===item.methodId)?.fields.find(field=>field.key===p.key)?.label||p.key)+(p.required?' (obrigatório)':' (opcional)')).join(', ')}</p>)}
      </details>}
     </div>
     <label className="field">Origem das amostras *
      <select required value={sampleOrigin} {...validity('sampleOrigin')} onChange={event=>setSampleOrigin(event.target.value as SampleOrigin|'')}>
       <option value="">Selecione</option>{Object.entries(sampleOriginLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select>
      <small>Na coleta própria, a equipe planeja e executa a coleta. Na entrega do cliente, o fluxo começa pelo recebimento.</small>
      {fieldError('sampleOrigin')}
     </label>
     <label className="field">Prazo acordado (opcional)
      <input type="date" value={deliveryDueDate} onChange={event=>setDeliveryDueDate(event.target.value)}/>
     </label>
    </div>
    {error&&<p role="alert" className="error">{error}</p>}
    <div className="form-footer"><button className="button primary" type="submit">{busy?'Criando OS…':'Criar OS e continuar'}<ArrowRight size={16}/></button></div>
   </fieldset></form>
  </Panel>
 </>
}

export function OrderDetail() {
 const {id}=useParams()
 const {base,demo}=usePaths()
 const {user}=useAuth()
 if(demo||!id)return <Navigate to={base+'/service-orders'} replace/>
 return <OperationalOrder key={JSON.stringify([user?.id,user?.laboratoryId,id])} id={id} base={base} laboratoryId={user?.laboratoryId}/>
}
