import { PlanningOption, usePlanningOptions } from '../components/PlanningOption'
import { PreparationCatalog } from '../components/PreparationCatalog'
import { PreparationHistory, RouteDispatch } from '../components/RouteDispatch'
import { CollectionSheet } from '../components/CollectionSheet'
import { FieldCorrections } from '../components/FieldCorrections'
import { conditionOptions, fieldOperations, type FieldProfile, type Measurement } from '../services/field-operations'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { Badge, Heading, Modal, Panel, usePaths } from '../components/common'
import { LabelPrint, type PrintableLabel } from '../components/SampleLabels'
import { useAuth } from '../context/AuthContext'
import { date } from '../data/demo'
import { ordersService, type ServiceOrderSummary } from '../services/service-orders'
import {
 collectionRoutesService as collection, dispatchLabels, formatBottleNumber, outcomeLabels,
 type Bottle, type Collector, type FieldPlan, type PointPlan, type RecurringPlan, type SavedPlan, type Candidate, type DispatchItems, type Outcome, type Plan, type PlannedStop, type Route, type RouteSummary, type Stop,
} from '../services/collection-routes'
import './collection-routes.css'

const localDay = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const dateTime = (value: string) => new Date(value).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
const message = (error: unknown) => error instanceof Error ? error.message : 'Não foi possível concluir a operação.'
const read = (form: FormData, key: string) => String(form.get(key) ?? '').trim()
const readPlan = (form: FormData): Plan => ({
 plannedDate:read(form,'date'), collector:read(form,'collector')||'Coletador selecionado',
 collectorId:read(form,'collectorId')||undefined,
})

function RouteStatus({dispatchedAt, complete, ready}: {dispatchedAt: string | null; complete: boolean; ready?:boolean}) {
 return <Badge tone={complete?'assinado':dispatchedAt?'teal':'aguardando_validacao'}>
  {complete?'Concluída':ready?'Aguardando conclusão':dispatchedAt?'Em campo':'Planejada'}
 </Badge>
}

export function CollectionSchedule() {
 const { base, demo } = usePaths()
 const { user } = useAuth()
 if (demo) return <Navigate to={base} replace/>
 return <ScheduleContent key={JSON.stringify([user?.id,user?.laboratoryId])} base={base} lab={user?.laboratoryId} canConfigure={user?.role==='ADMIN'}/>
}

function ScheduleContent({base,lab,canConfigure}:{base:string; lab?:string;canConfigure:boolean}) {
 const navigate = useNavigate()
 const [params,setParams] = useSearchParams()
 const orderId = params.get('os')
 const requestedDay = params.get('dia')
 const day = requestedDay && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(requestedDay) ? requestedDay : null
 const requestedMonth = day?.slice(0,7) || params.get('month')
 const [month, setMonth] = useState(() => requestedMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth)
  ? requestedMonth : localDay().slice(0,7))
 const [routes, setRoutes] = useState<RouteSummary[]>()
 const fieldFromOrder = Boolean(orderId && params.get('campo')==='1')
 const [planning, setPlanning] = useState(Boolean(orderId) && !fieldFromOrder)
 const [fieldEditor,setFieldEditor]=useState<{plan?:SavedPlan; recurring:boolean} | undefined>(()=>fieldFromOrder?{recurring:false}:undefined)
 const [plans,setPlans]=useState<SavedPlan[]>([])
 const [revision,setRevision]=useState(0)
 const [feedback,setFeedback]=useState('')
 const [generating,setGenerating]=useState(false)
 const [configuring,setConfiguring]=useState(false)
 const [preparing,setPreparing]=useState(false)
 const [error, setError] = useState('')
 useEffect(() => {
  let active = true
  setRoutes(undefined)
  setError('')
  collection.list(month,lab).then(data=>{if(active)setRoutes(data)})
   .catch(error=>{if(active)setError(message(error))})
  return ()=>{active=false}
 }, [lab,month,revision])
 useEffect(()=>{
  let active=true
  collection.plans(lab).then(data=>{if(active)setPlans(data)}).catch(error=>{if(active)setFeedback(message(error))})
  return ()=>{active=false}
 },[lab,revision])
 async function generate(id:string){
  setGenerating(true)
  setFeedback('')
  try {
   const {created}=await collection.generate(id,month,lab)
   setFeedback(created ? `${created} rota(s) criada(s) para o mês.` : 'As ocorrências deste plano já constam no mês.')
   setRevision(value=>value+1)
  }catch(error){setFeedback(message(error))}finally{setGenerating(false)}
 }

 const visibleRoutes=day?routes?.filter(route=>route.plannedDate.slice(0,10)===day):routes
 return <>
  {preparing && <PreparationCatalog lab={lab} canConfigure={canConfigure} onClose={()=>setPreparing(false)}/>}
  {orderId&&<Link className="back-link" to={base+'/service-orders/'+orderId}>Voltar à ordem de serviço</Link>}
  <Heading title="Cronograma de coletas" description="Planeje as coletas e acompanhe as rotas em campo."
   action={<div className="collection-actions">
    <button className="button" onClick={()=>setPreparing(true)}>Equipamentos, calibração e preparo de frascos</button>
    <button className="button primary" onClick={()=>setFieldEditor({recurring:false})}>Planejar rota avulsa</button>
   </div>}/>
  <Panel title="Rotas do mês" action={<label className="field">Mês
   <input type="month" value={month} onChange={event=>{if(event.target.value){setMonth(event.target.value);if(day){const next=new URLSearchParams(params);next.delete('dia');next.set('month',event.target.value);setParams(next)}}}}/>
  </label>}>
   {day&&<div className="collection-actions"><p>Rotas de {date(day)}</p>
    <button className="button small" onClick={()=>{const next=new URLSearchParams(params);next.delete('dia');next.set('month',month);setParams(next)}}>Mostrar mês inteiro</button></div>}
   {error ? <p role="alert" className="error">{error}</p> : !visibleRoutes ? <p role="status">Carregando rotas…</p>
    : visibleRoutes.length===0 ? <p>{day?'Nenhuma rota planejada para este dia.':'Nenhuma rota planejada para este mês.'}</p>
    : <div className="table-wrap"><table>
     <thead><tr><th>Data planejada</th><th>Rota</th><th>Coletador</th><th>Pontos registrados</th><th>Situação</th><th>Ações</th></tr></thead>
     <tbody>{visibleRoutes.map(route=><tr key={route.id}>
      <td>{date(route.plannedDate)}</td><td>{route.name||'Rota de coleta'}</td><td>{route.collector}</td><td>{route.executedCount} de {route.stopCount}</td>
      <td><RouteStatus dispatchedAt={route.dispatchedAt} complete={Boolean(route.completedAt)||(!route.name&&route.executedCount===route.stopCount)} ready={route.executedCount===route.stopCount}/></td>
      <td><Link className="button small" to={base+'/collection-routes/'+route.id}>Ver rota</Link></td>
     </tr>)}</tbody>
    </table></div>}
  </Panel>
  <Panel title="Planos de coleta" action={<button className="button" onClick={()=>setFieldEditor({recurring:true})}>Novo plano</button>}>
   {feedback&&<p role="status">{feedback}</p>}
   {!plans.length?<p>Nenhum plano salvo.</p>:<ul className="collection-points">{plans.map(plan=><li key={plan.id}>
    <strong>{plan.name}</strong>
    <span>{plan.recurrence==='WEEKLY'?'Semanal':'Mensal'} · {plan.points.length} ponto(s)</span>
    <div className="collection-actions">
     <button className="button small" onClick={()=>setFieldEditor({recurring:true,plan})}>Editar plano</button>
     <button className="button small primary" disabled={generating} onClick={()=>void generate(plan.id)}>Gerar para {month.slice(5)}/{month.slice(0,4)}</button>
    </div>
   </li>)}</ul>}
  </Panel>
  {fieldEditor&&<FieldPlanner lab={lab} recurring={fieldEditor.recurring} existing={fieldEditor.plan}
   defaultDate={month===localDay().slice(0,7)?localDay():month+'-01'}
   onClose={()=>setFieldEditor(undefined)} onSave={async data=>{
    if ('recurrence' in data){
     await collection.savePlan(data,lab,fieldEditor.plan?.id)
     setRevision(value=>value+1)
    }else{
     const route=await collection.createField(data,lab)
     navigate(orderId?base+'/service-orders/'+orderId+'?'+new URLSearchParams({vincularRota:route.id})+'#proxima-acao'
      :base+'/collection-routes/'+route.id)
    }
   }}/>}
  {canConfigure&&<Panel title="Medições de campo"><button className="button" onClick={()=>setConfiguring(true)}>Configurar perfis</button></Panel>}
  {configuring&&<ProfileEditor lab={lab} onClose={()=>setConfiguring(false)}/>}
  {planning&&<PlanEditor lab={lab} orderId={orderId} sampleId={params.get('amostra')} defaultDate={month===localDay().slice(0,7)?localDay():month+'-01'}
   onClose={()=>setPlanning(false)} onSave={route=>navigate(base+'/collection-routes/'+route.id+(orderId?'?'+new URLSearchParams({os:orderId}):''))}/>}
 </>
}

function PlanFields({plannedDate,collector}:{plannedDate:string; collector?:string}) {
 return <div className="collection-fields">
  <label className="field">Data planejada<input type="date" name="date" required defaultValue={plannedDate.slice(0,10)}/></label>
  <label className="field">Coletador<input name="collector" required maxLength={200} defaultValue={collector}/></label>
 </div>
}

function OrderButtons({index,count,move}:{index:number; count:number; move:(offset:number)=>void}) {
 return <div className="collection-actions">
  <button type="button" className="button small" disabled={index===0} onClick={()=>move(-1)} aria-label={'Subir ponto '+(index+1)}>Subir</button>
  <button type="button" className="button small" disabled={index===count-1} onClick={()=>move(1)} aria-label={'Descer ponto '+(index+1)}>Descer</button>
 </div>
}

function reorder<T>(list:T[], index:number, offset:number) {
 const result = [...list]
 const target = index+offset
 if (target>=0&&target<list.length) [result[index],result[target]]=[result[target],result[index]]
 return result
}

function ActionForm({title, submitLabel, onClose, onSubmit, children}: {
 title:string; submitLabel:string; onClose:()=>void; onSubmit:(form:FormData)=>Promise<void>; children:React.ReactNode
}) {
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 async function submit(event:FormEvent<HTMLFormElement>) {
  event.preventDefault()
  if(busy)return
  setBusy(true)
  setError('')
  try{await onSubmit(new FormData(event.currentTarget));onClose()}
  catch(error){setError(message(error))}
  finally{setBusy(false)}
 }
 return <Modal title={title} onClose={()=>{if(!busy)onClose()}}>
  <form onSubmit={submit}>
   <fieldset disabled={busy} className="collection-form">
    {children}
    {error&&<p role="alert" className="error">{error}</p>}
    <button className="button primary" type="submit">{busy?'Salvando…':submitLabel}</button>
   </fieldset>
  </form>
 </Modal>
}

function PlanEditor({lab,orderId,sampleId,defaultDate,onClose,onSave}:{
 lab?:string; orderId:string|null; sampleId:string|null; defaultDate:string; onClose:()=>void; onSave:(route:Route)=>void
}) {
 const [candidates,setCandidates]=useState<Candidate[]>()
 const [error,setError]=useState('')
 const [picked,setPicked]=useState(sampleId??'')
 const [filter,setFilter]=useState(Boolean(orderId))
 const [stops,setStops]=useState<PlannedStop[]>([])
 useEffect(()=>{
  let active=true
  collection.candidates(lab).then(data=>{if(active)setCandidates(data)})
   .catch(error=>{if(active)setError(message(error))})
  return ()=>{active=false}
 },[lab])
 const available=candidates?.filter(candidate=>(!filter||candidate.serviceOrderId===orderId)&&!stops.some(stop=>stop.sampleId===candidate.id))
 function addPoint() {
  const candidate=available?.find(row=>row.id===picked)
  if(!candidate||stops.length>=50)return
  setStops(current=>[...current,{sampleId:candidate.id,location:candidate.location,sheet:candidate.identification,bottles:1}])
  setPicked('')
 }
 function changeStop<K extends keyof PlannedStop>(id:string,key:K,value:PlannedStop[K]) {
  setStops(current=>current.map(stop=>stop.sampleId===id?{...stop,[key]:value}:stop))
 }
 return <ActionForm title="Gerar rota planejada" submitLabel="Salvar rota" onClose={onClose} onSubmit={async form=>{
  if(!stops.length)throw new Error('Adicione ao menos um ponto de coleta.')
  onSave(await collection.create(readPlan(form),stops,lab))
 }}>
  <PlanFields plannedDate={defaultDate}/>
  <div className="collection-actions">
   <label className="field">Amostra da OS<select value={picked} onChange={event=>setPicked(event.target.value)}>
    <option value="">Selecione uma amostra</option>
    {available?.map(candidate=><option key={candidate.id} value={candidate.id}>
     OS {candidate.orderNumber} · {candidate.identification}{candidate.location?' · '+candidate.location:''}
    </option>)}
   </select></label>
   <button className="button" type="button" onClick={addPoint} disabled={!picked||stops.length>=50}>Adicionar ponto</button>
  </div>
  {orderId&&<label><input type="checkbox" checked={filter} onChange={event=>{setFilter(event.target.checked);setPicked('')}}/> Mostrar somente amostras desta OS</label>}
  {error?<p role="alert" className="error">{error}</p>:!candidates?<p role="status">Carregando amostras…</p>
   :available?.length===0&&<p>Nenhuma amostra de coleta própria disponível para adicionar.</p>}
  <ol className="collection-points">{stops.map((stop,index)=><li key={stop.sampleId}>
   <strong>{candidates?.find(candidate=>candidate.id===stop.sampleId)?.identification}</strong>
   <div className="collection-fields">
    <label className="field">Local do ponto<input required maxLength={200} value={stop.location} onChange={event=>changeStop(stop.sampleId,'location',event.target.value)}/></label>
    <label className="field">Ficha prevista<input required maxLength={200} value={stop.sheet} onChange={event=>changeStop(stop.sampleId,'sheet',event.target.value)}/></label>
    <label className="field">Frascos<input type="number" min={1} max={20} required value={stop.bottles||''} onChange={event=>changeStop(stop.sampleId,'bottles',Number(event.target.value))}/></label>
   </div>
   <OrderButtons index={index} count={stops.length} move={offset=>setStops(current=>reorder(current,index,offset))}/>
   <button className="text-button" type="button" onClick={()=>setStops(current=>current.filter(point=>point.sampleId!==stop.sampleId))}>Remover ponto</button>
  </li>)}</ol>
 </ActionForm>
}

export function CollectionRouteDetail() {
 const {base,demo}=usePaths()
 const {id}=useParams()
 const {user}=useAuth()
 if(demo||!id)return <Navigate to={base} replace/>
 return <RouteContent key={JSON.stringify([user?.id,user?.laboratoryId,id])} id={id} lab={user?.laboratoryId} base={base}/>
}

type Edit = {kind:'edit'|'dispatch'|'link'|'box'} | {kind:'execution'|'reschedule'|'sheet'; stop:Stop}
function RouteContent({id,lab,base}:{id:string; lab?:string; base:string}) {
 const navigate=useNavigate()
 const [route,setRoute]=useState<Route>()
 const [error,setError]=useState('')
 const [params]=useSearchParams()
 const {state}=useLocation()
 const orderId=params.get('os')
 const [edit,setEdit]=useState<Edit|undefined>(()=>state?.inspectionSample?{kind:'box'}:undefined)
 const activeLaboratoryName=useAuth().user?.laboratoryName
 const [printing,setPrinting]=useState<'labels'|'sheets'>()
 const [selected,setSelected]=useState<string[]>([])
 const [completing,setCompleting]=useState(false)
 useEffect(()=>{
  let active=true
  collection.detail(id,lab).then(data=>{if(active)setRoute(data)})
   .catch(error=>{if(active)setError(message(error))})
  return ()=>{active=false}
 },[id,lab])
 const guidedAction=params.get('acao')
 const guidedStop=params.get('ponto')
 const openedGuide=useRef('')
 useEffect(()=>{
  if(!route||!guidedAction)return
  const key=route.id+':'+guidedAction+':'+guidedStop
  if(openedGuide.current===key)return
  openedGuide.current=key
  if(guidedAction==='despacho'&&!route.dispatchedAt)setEdit({kind:'dispatch'})
  if(guidedAction==='caixa'&&!route.boxReceipt)setEdit({kind:'box'})
  if(guidedAction==='remarcar'&&route.dispatchedAt){
   const stop=route.stops.find(row=>row.id===guidedStop&&!row.nextStop&&(row.outcome==='NOT_COLLECTED'||row.outcome==='PARTIAL'))
   if(stop)setEdit({kind:'reschedule',stop})
  }
  if(guidedAction==='campo'&&route.dispatchedAt){
   const stop=route.stops.find(row=>row.id===guidedStop&&!row.outcome)
   if(stop)setEdit({kind:'execution',stop})
  }
 },[route,guidedAction,guidedStop])
 const allExecuted=route?.stops.every(stop=>Boolean(stop.outcome))??false
 const complete=Boolean(route?.completedAt)||(!route?.name&&allExecuted)
 const printStops=route?.stops.filter(stop=>!selected.length||selected.includes(stop.id))??[]
 const field=Boolean(route?.name)
 const collectedSamples=[...new Map(route?.stops.flatMap(stop=>stop.plannedBottles.filter(bottle=>bottle.collected)
  .map(bottle=>[bottle.sample.id,bottle.sample] as const))).values()]
 const nextStop=route?.stops.find(stop=>!stop.outcome)
 const pendingInspection=collectedSamples.filter(sample=>sample.active!==false&&!sample.inspectionDecision)
 const nextInspection=pendingInspection.find(sample=>sample.id===state?.inspectionSample)||pendingInspection[0]
 const unlinkedSamples=collectedSamples.some(sample=>!sample.serviceOrderId)
 const routeState={fromCollectionRoute:id, originOrder:orderId}
 const inspectionPath=(sampleId:string)=>base+'/samples/'+sampleId+'#inspecao'
 const orderPath=orderId?base+'/service-orders/'+orderId+'#proxima-acao':undefined
 const routeBack=base+'/collection-routes'+(route?'?month='+route.plannedDate.slice(0,7):'')
 async function finish(){
  if(completing)return
  setCompleting(true)
  setError('')
  try{await collection.complete(id,lab);setRoute(await collection.detail(id,lab))}
  catch(error){setError(message(error))}finally{setCompleting(false)}
 }
 return <>
  <Link className="back-link" to={orderPath||routeBack}>{orderPath?'Voltar à ordem de serviço':'Voltar ao cronograma'}</Link>
  <Heading title={route?(route.name||'Rota de coleta')+' · '+date(route.plannedDate):'Rota de coleta'} description={route?'Coletador: '+route.collector:''}
   action={route&&<RouteStatus dispatchedAt={route.dispatchedAt} complete={complete} ready={allExecuted}/>}/>
  {error&&<p role="alert" className="error">{error}</p>}
  {!route&&!error&&<p role="status">Carregando rota…</p>}
  {route&&<>
   {guidedAction!=='executar-rota'&&orderPath&&route.stops.some(stop=>stop.plannedBottles.some(({sample,collected})=>
    sample.active!==false&&!sample.serviceOrderId&&(collected||stop.outcome===null)))&&
    <Link className="button" to={base+'/service-orders/'+orderId+'?vincularRota='+encodeURIComponent(route.id)+'#proxima-acao'}>Voltar à OS e selecionar amostras</Link>}
   {guidedAction!=='executar-rota'&&<Panel title="Próxima ação">
    {!route.dispatchedAt ?
     <button className="button primary" onClick={()=>setEdit({kind:'dispatch'})}>Registrar saída</button>
    : nextStop ?
     <button className="button primary" onClick={()=>setEdit({kind:'execution',stop:nextStop})}>Registrar coleta em {nextStop.location}</button>
    : collectedSamples.length>0&&!route.boxReceipt ?
     <button className="button primary" onClick={()=>setEdit({kind:'box'})}>Receber caixa</button>
    : orderId&&unlinkedSamples ?
     <button className="button primary" onClick={()=>setEdit({kind:'link'})}>Vincular amostras à OS</button>
    : field&&!complete ?
     <button className="button primary" disabled={completing} onClick={()=>void finish()}>Concluir rota</button>
    : orderPath ? <Link className="button primary" to={orderPath}>Continuar na OS</Link>
    : nextInspection ? <Link className="button primary" to={inspectionPath(nextInspection.id)} state={routeState}>Conferir recebimento das amostras</Link>
    : <p>Execução registrada.</p>}
   </Panel>}
   <Panel title="Planejamento" action={!route.dispatchedAt&&<button className="button" onClick={()=>setEdit({kind:'edit'})}>Editar planejamento</button>}>
    <p>{route.stops.length} ponto(s) · {route.stops.reduce((total,stop)=>total+sampleCount(stop),0)} amostra(s) · {route.stops.reduce((total,stop)=>total+stop.bottles,0)} frasco(s)</p>
    <div className="collection-actions">
     <button className="button" onClick={()=>setPrinting('labels')}>Imprimir etiquetas{selected.length?' da seleção':''}</button>
     <button className="button" onClick={()=>setPrinting('sheets')}>Imprimir fichas{selected.length?' da seleção':''}</button>
     {guidedAction!=='executar-rota'&&unlinkedSamples&&!(orderId&&allExecuted&&route.boxReceipt)&&<button className="button" onClick={()=>setEdit({kind:'link'})}>Vincular amostras à OS</button>}
    </div>
   </Panel>
   <Panel title="Despacho">
    {route.dispatchedAt?<dl>
     <dt>Responsável</dt><dd>{route.dispatchedBy}</dd><dt>Horário da saída</dt><dd>{dateTime(route.dispatchedAt)}</dd>
     {Object.entries(dispatchLabels).map(([key,label])=><div key={key}>
      <dt>{label}</dt><dd>{route.dispatchItems?.[key as keyof DispatchItems]||'Não registrado'}</dd>
     </div>)}
    </dl>:<p>Confira as fichas, os frascos e as etiquetas e registre os materiais entregues na saída.</p>}
    {!route.dispatchedAt && route.preparation && <p>Preparação salva · {route.preparation.deviceIds.length} equipamento(s) · {route.preparation.assignments.length} frasco(s) com lote</p>}
    {route.dispatchedAt && <PreparationHistory snapshot={route.dispatchEvidence} route={route} lab={lab}/>}
   </Panel>
   {guidedAction!=='executar-rota'&&collectedSamples.length>0&&<Panel title="Recebimento da caixa" action={!route.boxReceipt&&nextStop&&
    <button className="button" onClick={()=>setEdit({kind:'box'})}>Receber caixa</button>}>
    {route.boxReceipt&&<p>Caixa {route.dispatchItems?.cooler||'do despacho'} · {dateTime(route.boxReceipt.arrivedAt)} · {route.boxReceipt.author?.name}
     {' · '}{route.boxReceipt.condition} · {route.boxReceipt.storage}
     {route.boxReceipt.temperature!==undefined&&' · Temperatura da caixa '+route.boxReceipt.temperature+' °C'}</p>}
    {route.boxReceipt&&<FieldCorrections kind="BOX" id={id} lab={lab}/>}
    {route.boxReceipt&&<ul>{collectedSamples.map(sample=><li key={sample.id}>
     <Link to={inspectionPath(sample.id)} state={routeState}>{sample.identification} · {sample.inspectionDecision?'Ver recebimento':'Inspecionar amostra'}</Link>
    </li>)}</ul>}
   </Panel>}
   {guidedAction==='executar-rota'&&orderPath&&allExecuted&&<Link className="button primary" to={orderPath}>Voltar à OS para o recebimento</Link>}
   <Panel title="Pontos e fichas previstas">
    {groupStops(route.stops).map((group,index)=><section key={index} className="collection-locality">
     <h3>{group.name}</h3><p>{group.stops.length} ponto(s) · {group.stops.reduce((sum,stop)=>sum+sampleCount(stop),0)} amostra(s) · {group.stops.reduce((sum,stop)=>sum+stop.bottles,0)} frasco(s)</p>
     <ol className="collection-points">{group.stops.map(stop=><li key={stop.id}>
      <label><input type="checkbox" checked={selected.includes(stop.id)} onChange={event=>setSelected(current=>
       event.target.checked?[...current,stop.id]:current.filter(id=>id!==stop.id))}/> Selecionar {stop.location} para impressão</label>
      <strong>{stop.location}</strong>
      {stop.sampleCode&&<span>{stop.sampleCode} {stop.serviceOrderId&&<Link to={base+'/service-orders/'+stop.serviceOrderId}>· OS {stop.orderNumber}</Link>}</span>}
      {stop.collectionType&&<span>{stop.collectionType}</span>}
      <span>Ficha {stop.sheet} · {stop.bottles} frasco(s) previstos {stop.plannedBottles.length>0&&
       '· '+stop.plannedBottles.filter(bottle=>bottle.collected).length+' coletado(s)'}</span>
      {stop.plannedBottles.length>0&&<ul>{stop.plannedBottles.map(bottle=><li key={bottleKey(bottle)}>
       {bottle.sample.identification} · Frasco {formatBottleNumber(bottle.number)} {bottle.sample.externalIdentification&&'· '+bottle.sample.externalIdentification} {bottle.collected&&'· Coletado'}
       {bottle.sample.recollectionOf&&<> · Recoleta de <Link to={base+'/samples/'+bottle.sample.recollectionOf.id}>
        {bottle.sample.recollectionOf.identification}</Link></>}
       {bottle.sample.serviceOrderId&&<Link to={base+'/service-orders/'+bottle.sample.serviceOrderId}> · Abrir OS</Link>}
      </li>)}</ul>}
      <div className="collection-actions">
       <Badge>{stop.outcome?outcomeLabels[stop.outcome]:'Aguardando execução'}</Badge>
       <button className="button small" onClick={()=>setEdit({kind:'sheet',stop})}>Abrir ficha de campo</button>
       {(stop.outcome==='PARTIAL'||stop.outcome==='NOT_COLLECTED')&&!stop.nextStop&&
        <button className="button small" onClick={()=>setEdit({kind:'reschedule',stop})}>Remarcar ponto</button>}
      </div>
      {stop.executedAt&&<span>Registro: {dateTime(stop.executedAt)} · {stop.executedBy}</span>}
      {stop.collectedAt&&<span>Coleta: {dateTime(stop.collectedAt)}</span>}
      {stop.reason&&<span>Motivo: {stop.reason}</span>}
      {stop.observations&&<span>Observações: {stop.observations}</span>}
      {stop.previousStop&&<Link to={base+'/collection-routes/'+stop.previousStop.routeId}>Ver visita anterior</Link>}
      {stop.nextStop&&<Link to={base+'/collection-routes/'+stop.nextStop.routeId}>Ver remarcação</Link>}
     </li>)}</ol>
    </section>)}
   </Panel>
   {edit?.kind==='edit'&&<EditRoute route={route} lab={lab} onClose={()=>setEdit(undefined)} onSave={setRoute}/>}
   {edit?.kind==='dispatch'&&<RouteDispatch route={route} lab={lab} onClose={()=>setEdit(undefined)} onSaved={setRoute}/>}
   {edit?.kind==='sheet'&&<Modal title="Ficha de campo" onClose={()=>setEdit(undefined)}>
    <CollectionSheet route={route} stop={edit.stop}/>
    {edit.stop.fieldRecord&&<><FieldRecordSummary record={edit.stop.fieldRecord} stop={edit.stop}/><FieldCorrections kind="FIELD" id={edit.stop.id} lab={lab}/></>}
    <div className="collection-actions">
     <button className="button" onClick={()=>{setSelected([edit.stop.id]);setEdit(undefined);setPrinting('sheets')}}>Imprimir ficha do ponto</button>
     {route.dispatchedAt&&!edit.stop.outcome&&<button className="button primary" onClick={()=>setEdit({kind:'execution',stop:edit.stop})}>Registrar execução</button>}
    </div>
   </Modal>}
   {edit?.kind==='box'&&!route.boxReceipt&&collectedSamples.length>0&&<ActionForm title="Receber caixa do despacho" submitLabel="Confirmar chegada" onClose={()=>setEdit(undefined)}
    onSubmit={async form=>{
     await fieldOperations.receiveBox(id,{arrivedAt:new Date(read(form,'arrivedAt')).toISOString(),
      temperature:read(form,'temperature')||undefined,condition:read(form,'condition'),storage:read(form,'storage')},lab)
     setRoute(await collection.detail(id,lab))
     if(state?.inspectionSample&&collectedSamples.some(sample=>sample.id===state.inspectionSample))
      navigate(inspectionPath(state.inspectionSample),{replace:true,state:routeState})
    }}>
    <p>Caixa {route.dispatchItems?.cooler||'do despacho'} · {collectedSamples.length} amostra(s) coletada(s)</p>
    <label className="field">Data e hora da chegada<input name="arrivedAt" type="datetime-local" required/></label>
    <label className="field">Temperatura da caixa (°C)<input name="temperature" inputMode="decimal" placeholder="Não informada"/></label>
    <label className="field">Condição da caixa<input name="condition" required maxLength={500}/></label>
    <label className="field">Local de armazenamento<input name="storage" required maxLength={500}/></label>
   </ActionForm>}
   {edit?.kind==='execution'&&<RoutePointExecution route={route} stop={edit.stop} lab={lab}
    onClose={()=>setEdit(undefined)} onSaved={async()=>setRoute(await collection.detail(id,lab))}/>}
   {edit?.kind==='link'&&<LinkOrder lab={lab} samples={collectedSamples} orderId={orderId} onClose={()=>setEdit(undefined)} onSave={async (orderId,sampleIds)=>{
    await collection.linkOrder(id,orderId,sampleIds,lab);setRoute(await collection.detail(id,lab))
   }}/>}
   {edit?.kind==='reschedule'&&<ActionForm title="Remarcar ponto" submitLabel="Gerar nova visita" onClose={()=>setEdit(undefined)}
    onSubmit={async form=>{
     const next=await collection.reschedule(id,edit.stop.id,readPlan(form),lab)
     navigate(base+'/collection-routes/'+next.id)
    }}>
    <p>A visita original de {edit.stop.location} continuará no histórico.</p>
    <RoutePlanFields lab={lab} plannedDate={localDay()} route={route}/>
   </ActionForm>}
   {printing==='labels'&&<LabelPrint title="Etiquetas da rota" laboratoryId={lab} onClose={()=>setPrinting(undefined)} labels={printStops.flatMap<PrintableLabel>(stop=>
    stop.plannedBottles.length ? stop.plannedBottles.map(bottle=>({
     id:stop.id+':'+bottle.sample.id+':'+bottle.number, identification:bottle.sample.identification, origin:'Coleta própria',
     serviceOrderNumber:bottle.sample.serviceOrder?.number??stop.orderNumber??undefined,
     location:stop.location, bottleNumber:bottle.number, bottleRef:{stopId:stop.id,sampleId:bottle.sample.id,number:bottle.number},
    })) : Array.from({length:stop.bottles},(_,index)=>({
     id:stop.id+'-'+index, identification:stop.sampleCode, origin:'Coleta própria', serviceOrderNumber:stop.orderNumber??undefined,
     location:stop.location, pointCode:stop.pointCode, laboratory:activeLaboratoryName, bottleNumber:index+1,
    })))}/>}
   {printing==='sheets'&&<FieldSheets route={route} stops={printStops} lab={lab} onClose={()=>setPrinting(undefined)}/>}

  </>}
 </>
}

function EditRoute({route,lab,onClose,onSave}:{route:Route;lab?:string;onClose:()=>void;onSave:(route:Route)=>void}) {
 const [stops,setStops]=useState(route.stops)
 return <ActionForm title="Editar planejamento" submitLabel="Salvar planejamento" onClose={onClose}
  onSubmit={async form=>onSave(await collection.edit(route.id,readPlan(form),stops.map(stop=>stop.id),lab))}>
  <RoutePlanFields lab={lab} plannedDate={route.plannedDate} route={route}/>
  {groupStops(stops).map((group,index,groups)=><section key={index} className="collection-locality">
   <h3>{group.name}</h3>
   {groups.length>1&&<div className="collection-actions">
    <button className="button small" type="button" disabled={index===0} onClick={()=>setStops(reorder(groups,index,-1).flatMap(row=>row.stops))}>Subir localidade</button>
    <button className="button small" type="button" disabled={index===groups.length-1} onClick={()=>setStops(reorder(groups,index,1).flatMap(row=>row.stops))}>Descer localidade</button>
   </div>}
   <ol className="collection-points">{group.stops.map((stop,pointIndex)=><li key={stop.id}>
    <strong>{stop.location}{stop.sampleCode&&' · '+stop.sampleCode}</strong>
    <OrderButtons index={pointIndex} count={group.stops.length} move={offset=>
     setStops(groups.flatMap((row,i)=>i===index?reorder(row.stops,pointIndex,offset):row.stops))}/>
   </li>)}</ol>
  </section>)}
 </ActionForm>
}

export function RoutePointExecution({route,stop,lab,onClose,onSaved}:{
 route:Route; stop:Stop; lab?:string; onClose:()=>void; onSaved:()=>void|Promise<void>
}) {
 const {user}=useAuth()
 if(stop.plannedBottles.length)return <FieldExecutionEditor equipment={route.dispatchEvidence?.devices??[]}
  stop={stop} lab={lab} collectorId={route.collectorId||user?.id} onClose={onClose} onSave={async data=>{
   await collection.fieldExecution(route.id,stop.id,data,lab)
   await onSaved()
  }}/>
 return <ExecutionEditor stop={stop} onClose={onClose} onSave={async(outcome,reason)=>{
  await collection.execution(route.id,stop.id,outcome,reason,lab)
  await onSaved()
 }}/>
}

function ExecutionEditor({stop,onClose,onSave}:{stop:Stop;onClose:()=>void;onSave:(outcome:Outcome,reason?:string)=>Promise<void>}) {
 const [outcome,setOutcome]=useState<Outcome|''>('')
 return <ActionForm title={'Registrar execução · '+stop.location} submitLabel="Salvar execução" onClose={onClose} onSubmit={async form=>{
  if(!outcome)return
  await onSave(outcome,read(form,'reason')||undefined)
 }}>
  <p>{stop.location} · {stop.sampleCode}</p>
  <label className="field">Resultado da visita<select required value={outcome} onChange={event=>setOutcome(event.target.value as Outcome|'')}>
   <option value="">Selecione</option>
   {Object.entries(outcomeLabels).map(([value,label])=><option value={value} key={value}>{label}</option>)}
  </select></label>
  {outcome&&<label className="field">Motivo<textarea name="reason" maxLength={1000} required={outcome!=='COLLECTED'}/></label>}
 </ActionForm>
}

function groupStops<T extends {locality:string|null}>(stops:T[]) {
 const groups:{name:string; stops:T[]}[]=[]
 for(const stop of stops){
  const name=stop.locality||'Pontos da rota'
  const last=groups.at(-1)
  if(last?.name===name)last.stops.push(stop)
  else groups.push({name,stops:[stop]})
 }
 return groups
}

const sampleCount=(stop:Stop)=>stop.plannedBottles.length?
 new Set(stop.plannedBottles.map(bottle=>bottle.sample.id)).size:1
const bottleKey=(bottle:Bottle)=>JSON.stringify([bottle.sample.id,bottle.number])

function CollectorSelect({lab,initial}:{lab?:string;initial?:string}) {
 const [collectors,setCollectors]=useState<Collector[]>()
 const [error,setError]=useState('')
 useEffect(()=>{
  let active=true
  collection.collectors(lab).then(value=>{if(active)setCollectors(value)})
   .catch(error=>{if(active)setError(message(error))})
  return ()=>{active=false}
 },[lab])
 return <label className="field">Coletador
  <select name="collectorId" required key={collectors?'loaded':'loading'} defaultValue={initial||''}>
   <option value="">{collectors?'Selecione o coletador':'Carregando coletadores…'}</option>
   {collectors?.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}
  </select>
  {error&&<span role="alert">{error}</span>}
 </label>
}

function RoutePlanFields({route,lab,plannedDate}:{route:Route;lab?:string;plannedDate:string}) {
 if(!route.collectorId)return <PlanFields plannedDate={plannedDate} collector={route.collector}/>
 return <div className="collection-fields">
  <label className="field">Data planejada<input type="date" name="date" required defaultValue={plannedDate.slice(0,10)}/></label>
  <CollectorSelect lab={lab} initial={route.collectorId}/>
 </div>
}

type DraftPoint=PointPlan & {key:string}
const blankSample=()=>({type:'Água',bottles:1})
const blankPoint=(locality=''):DraftPoint=>({
 key:crypto.randomUUID(),locality,location:'',collectionType:'Coleta de água',samples:[blankSample()],
})

export function FieldPlanner({lab,recurring,existing,defaultDate,onClose,onSave,orderNumber}:{
 lab?:string;recurring:boolean;existing?:SavedPlan;orderNumber?:string;defaultDate:string;onClose:()=>void
 onSave:(plan:FieldPlan|RecurringPlan)=>Promise<void>
}) {
 const [points,setPoints]=useState<DraftPoint[]>(()=>existing?
  existing.points.map(point=>({...point,key:crypto.randomUUID()})):[blankPoint()])
 const {sampleTypes}=usePlanningOptions(lab)
 const [recurrence,setRecurrence]=useState<'MONTHLY'|'WEEKLY'>(existing?.recurrence??'MONTHLY')
 const days=['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado']
 function update(pointId:string,apply:(point:DraftPoint)=>DraftPoint){
  setPoints(current=>current.map(point=>point.key===pointId?apply(point):point))
 }
 return <ActionForm title={recurring?(existing?'Editar plano de coleta':'Novo plano de coleta'):orderNumber?'Planejar rota de coleta · OS '+orderNumber:'Planejar rota avulsa'}
  submitLabel={recurring?'Salvar plano':orderNumber?'Criar e vincular rota':'Criar rota'} onClose={onClose} onSubmit={async form=>{
   const plan={name:read(form,'name'),collectorId:read(form,'collectorId'),
    points:points.map(({key,...point})=>point)}
   await onSave(recurring?{...plan,recurrence,day:Number(read(form,'day'))}:{...plan,plannedDate:read(form,'date')})
  }}>
  <fieldset className="collection-fields planner-header"><legend>Dados da rota</legend>
   <label className="field">Nome da rota<input name="name" required maxLength={200} defaultValue={existing?.name ?? (orderNumber ? 'Coleta · OS '+orderNumber : undefined)}/></label>
   <CollectorSelect lab={lab} initial={existing?.collectorId}/>
   {!recurring&&<label className="field">Data planejada<input name="date" type="date" required defaultValue={defaultDate}/></label>}
   {recurring&&<>
    <label className="field">Recorrência<select value={recurrence} onChange={event=>setRecurrence(event.target.value==='WEEKLY'?'WEEKLY':'MONTHLY')}>
     <option value="MONTHLY">Mensal</option><option value="WEEKLY">Semanal</option>
    </select></label>
    {recurrence==='MONTHLY'?<label className="field">Dia do mês
     <input name="day" type="number" min={1} max={31} required defaultValue={existing?.recurrence==='MONTHLY'?existing.day:1}/>
    </label>:<label className="field">Dia da semana
     <select name="day" defaultValue={existing?.recurrence==='WEEKLY'?existing.day:1}>
      {days.map((day,index)=><option key={day} value={index}>{day}</option>)}
     </select>
    </label>}
   </>}
  </fieldset>
  <ol className="collection-points planner-points">{points.map((point,index)=><li key={point.key}>
   <h3>Ponto {index+1}{point.location&&' · '+point.location}</h3>
   <div className="collection-fields">
    {(['locality','location','collectionType'] as const).map((key,i)=><label className="field" key={key}>
     {['Localidade','Ponto','Tipo de coleta'][i]}
     <input required maxLength={200} value={point[key]} onChange={event=>update(point.key,current=>({...current,[key]:event.target.value}))}/>
    </label>)}
   </div>
   <details><summary>Referência, código e outros dados opcionais</summary>
   <div className="collection-fields">
    {(['referencePoint','pointCode','interestedParty','protocol'] as const).map((key,i)=><label className="field" key={key}>
     {['Ponto de referência','Código do ponto','Interessado','Protocolo'][i]}
     <input maxLength={200} value={point[key]??''} onChange={event=>update(point.key,current=>({...current,[key]:event.target.value||undefined}))}/>
    </label>)}
   </div>
   </details>
   <h4>Amostras e frascos</h4>
   <ul className="collection-samples">{point.samples.map((sample,sampleIndex)=><li key={sampleIndex}>
    <div className="collection-fields">
     <PlanningOption label="Tipo de amostra" options={sampleTypes} value={sample.type} onChange={type=>
      update(point.key,current=>({...current,samples:current.samples.map((row,i)=>i===sampleIndex?{...row,type}:row)}))}/>
     <label className="field">Identificação externa<input maxLength={200} value={sample.externalIdentification??''}
      onChange={event=>update(point.key,current=>({...current,samples:current.samples.map((row,i)=>i===sampleIndex?{...row,externalIdentification:event.target.value||undefined}:row)}))}/></label>
     <label className="field">Frascos<input type="number" min={1} max={20} required value={sample.bottles||''}
      onChange={event=>update(point.key,current=>({...current,samples:current.samples.map((row,i)=>i===sampleIndex?{...row,bottles:Number(event.target.value)}:row)}))}/></label>
    </div>
    {point.samples.length>1&&<button className="text-button" type="button" onClick={()=>update(point.key,current=>
     ({...current,samples:current.samples.filter((_,i)=>i!==sampleIndex)}))}>Remover amostra</button>}
   </li>)}</ul>
   <div className="collection-actions">
    <button className="button small" type="button" disabled={point.samples.length>=10} onClick={()=>update(point.key,current=>
     ({...current,samples:[...current.samples,blankSample()]}))}>Adicionar amostra</button>
    <button className="button small" type="button" disabled={points.length>=50} onClick={()=>setPoints(current=>
     [...current.slice(0,index+1),{...blankPoint(point.locality),collectionType:point.collectionType},...current.slice(index+1)])}>Adicionar ponto nesta localidade</button>
    {points.length>1&&<button className="text-button" type="button" onClick={()=>setPoints(current=>current.filter(row=>row.key!==point.key))}>Remover ponto</button>}
   </div>
   {points.length>1&&<OrderButtons index={index} count={points.length} move={offset=>setPoints(current=>reorder(current,index,offset))}/>}
  </li>)}</ol>
  <button className="button" type="button" disabled={points.length>=50} onClick={()=>setPoints(current=>[...current,blankPoint()])}>Adicionar ponto em outra localidade</button>
 </ActionForm>
}

function FieldExecutionEditor({stop,lab,collectorId,onClose,onSave,equipment}:{stop:Stop;equipment:{id:string;code:string;name:string;parameters?:{parameter:string}[]}[];lab?:string;collectorId?:string;onClose:()=>void;onSave:(data:object)=>Promise<void>}) {
 const [outcome,setOutcome]=useState<Outcome|''>('')
 const [collected,setCollected]=useState<string[]>([])
 const [profiles,setProfiles]=useState<FieldProfile[]>()
 const [profileError,setProfileError]=useState('')
 useEffect(()=>{
  let active=true
  fieldOperations.profiles(lab).then(value=>{if(active)setProfiles(value)})
   .catch(error=>{if(active)setProfileError(message(error))})
  return ()=>{active=false}
 },[lab])
 const picked=stop.plannedBottles.filter(bottle=>outcome==='COLLECTED'||
  (outcome==='PARTIAL'&&collected.includes(bottleKey(bottle))))
 const samples=[...new Map(picked.map(bottle=>[bottle.sample.id,bottle.sample])).values()]
 const params=(profiles?.find(profile=>profile.collectionType===stop.collectionType)?.parameters??[])
  .flatMap(parameter=>(parameter.level==='SAMPLE'?samples:[undefined]).map(sample=>({parameter,sample})))
 return <ActionForm title={'Registrar execução · '+stop.location} submitLabel="Salvar execução" onClose={onClose} onSubmit={async form=>{
  if(!profiles)throw new Error(profileError||'Aguarde a configuração de medições.')
  const actual=outcome==='NOT_COLLECTED'?undefined:new Date(read(form,'collectedAt')).toISOString()
  const measurements=params.flatMap<Measurement>(({parameter,sample},index)=>{
   const value=read(form,'measurement'+index)
   const base={parameter:parameter.name,sampleId:sample?.id}
   if(read(form,'na'+index)){
    if(value)throw new Error('Informe um valor ou marque Não se aplica para '+parameter.name+'.')
    return [{...base,notApplicable:true}]
   }
   if(!value)return []
   const timestamp=read(form,'measurementTime'+index)
   return [{...base,value,measuredAt:timestamp?new Date(timestamp).toISOString():actual,equipmentId:read(form,'equipment'+index)||undefined}]
  })
  await onSave({
   outcome,reason:read(form,'reason')||undefined,observations:read(form,'observations')||undefined,
   collectedAt:actual,
   fieldRecord:{collectorId:read(form,'collectorId'),conditions:read(form,'conditions')||undefined,
    rainToday:read(form,'rainToday'),rainYesterday:read(form,'rainYesterday'),measurements},
   bottles:stop.plannedBottles.filter(bottle=>outcome==='COLLECTED'||
    (outcome==='PARTIAL'&&collected.includes(bottleKey(bottle))))
    .map(({sample,number})=>({sampleId:sample.id,number})),
  })
 }}>
  <p>{stop.locality} · {stop.location}</p>
  <label className="field">Resultado da visita<select required value={outcome} onChange={event=>setOutcome(event.target.value as Outcome|'')}>
   <option value="">Selecione</option>
   {Object.entries(outcomeLabels).map(([value,label])=><option value={value} key={value}>{label}</option>)}
  </select></label>
  {outcome&&outcome!=='NOT_COLLECTED'&&<label className="field">Data e hora reais da coleta
   <input type="datetime-local" name="collectedAt" required/>
  </label>}
  {outcome==='COLLECTED'&&<p>Todos os {stop.plannedBottles.length} frascos deste ponto serão registrados como coletados.</p>}
  {outcome==='PARTIAL'&&<div><strong>Frascos coletados</strong><ul>{stop.plannedBottles.map(bottle=><li key={bottleKey(bottle)}>
   <label><input type="checkbox" checked={collected.includes(bottleKey(bottle))} onChange={event=>setCollected(current=>
    event.target.checked?[...current,bottleKey(bottle)]:current.filter(code=>code!==bottleKey(bottle)))}/> {bottle.sample.identification} · Frasco {formatBottleNumber(bottle.number)}</label>
  </li>)}</ul></div>}
  {outcome&&outcome!=='COLLECTED'&&<label className="field">Motivo<textarea name="reason" required maxLength={1000}/></label>}
  <CollectorSelect lab={lab} initial={collectorId}/>
  <label className="field">Condições da coleta<input name="conditions" maxLength={500}/></label>
  <div className="collection-fields">{[['rainToday','Chuva no dia'],['rainYesterday','Chuva no dia anterior']].map(([name,label])=>
   <label className="field" key={name}>{label}<select name={name} defaultValue="UNKNOWN">
    {Object.entries(conditionOptions).map(([value,text])=><option key={value} value={value}>{text}</option>)}
   </select></label>)}</div>
  {profileError&&<p role="alert">{profileError}</p>}
  {outcome&&outcome!=='NOT_COLLECTED'&&params.map(({parameter,sample},index)=><fieldset key={parameter.name+sample?.id} className="collection-locality">
   <legend>{parameter.name}{sample&&' · '+sample.identification} {parameter.unit&&'('+parameter.unit+')'}</legend>
   <label className="field">Valor<input name={'measurement'+index} inputMode="decimal" required={parameter.required}/></label>
   <label className="field">Data e hora da medição (se diferente da coleta)<input type="datetime-local" name={'measurementTime'+index}/></label>
   {equipment.length>0&&<label className="field">Equipamento utilizado<select name={'equipment'+index}>
    <option value="">Selecione, quando aplicável</option>
    {equipment.filter(device=>device.parameters?.some(row=>row.parameter.toLowerCase()===parameter.name.toLowerCase()))
     .map(device=><option key={device.id} value={device.id}>{device.code} · {device.name}</option>)}
   </select></label>}
   {!parameter.required&&<label><input type="checkbox" name={'na'+index}/> Não se aplica</label>}
  </fieldset>)}
  <label className="field">Observações<textarea name="observations" maxLength={2000}/></label>
 </ActionForm>
}

function LinkOrder({lab,samples,orderId,onClose,onSave}:{
 lab?:string;samples:Bottle['sample'][];orderId:string|null;onClose:()=>void;onSave:(orderId:string,sampleIds:string[])=>Promise<void>
}) {
 const [orders,setOrders]=useState<ServiceOrderSummary[]>()
 const [error,setError]=useState('')
 const [selected,setSelected]=useState<string[]>([])
 useEffect(()=>{
  let active=true
  ordersService.list(lab).then(value=>{if(active)setOrders(value)}).catch(error=>{if(active)setError(message(error))})
  return ()=>{active=false}
 },[lab])
 return <ActionForm title="Vincular amostras à OS" submitLabel="Confirmar vínculo" onClose={onClose} onSubmit={async form=>{
  if(!selected.length)throw new Error('Selecione pelo menos uma amostra coletada.')
  await onSave(read(form,'order'),selected)
 }}>
  <label className="field">Ordem de serviço<select key={orders?'ready':'loading'} name="order" required defaultValue={orders?.some(order=>order.id===orderId)?orderId||'':''}>
   <option value="">{orders?'Selecione a OS':'Carregando ordens…'}</option>
   {orders?.map(order=><option value={order.id} key={order.id}>OS {order.number} · {order.internalUnit||order.client?.name||'Atendimento sem identificação'}</option>)}
  </select></label>
  {error&&<p role="alert" className="error">{error}</p>}
  <ul>{samples.filter(sample=>!sample.serviceOrderId).map(sample=><li key={sample.id}>
   <label><input type="checkbox" checked={selected.includes(sample.id)} onChange={event=>setSelected(current=>
    event.target.checked?[...current,sample.id]:current.filter(id=>id!==sample.id))}/> {sample.identification}</label>
  </li>)}</ul>
 </ActionForm>
}

function FieldSheets({route,stops,lab,onClose}:{route:Route;stops:Stop[];lab?:string;onClose:()=>void}) {
 const [profiles,setProfiles]=useState<FieldProfile[]>()
 const [error,setError]=useState('')
 useEffect(()=>{
  let active=true
  fieldOperations.profiles(lab).then(rows=>{if(active)setProfiles(rows)})
   .catch(reason=>{if(active)setError(message(reason))})
  return ()=>{active=false}
 },[lab])
 return <Modal title="Fichas de coleta" onClose={onClose}>
  <div className="collection-sheet-print">
   {stops.map(stop=><CollectionSheet key={stop.id} route={route} stop={stop}
    profile={profiles?.find(row=>row.collectionType===stop.collectionType)}/>)}
  </div>
  {error&&<p role="alert" className="error">{error}</p>}
  <button className="button primary" disabled={!profiles} onClick={()=>window.print()}>Imprimir fichas</button>
 </Modal>
}


function FieldRecordSummary({record,stop}:{record:NonNullable<Stop['fieldRecord']>;stop:Stop}){
 const label=(value:string)=>conditionOptions[value as keyof typeof conditionOptions]||value
 return <section>
  <h3>Execução registrada</h3>
  <p>Coletador efetivo {record.collectorName} · Chuva no dia {label(record.rainToday)} · Chuva no dia anterior {label(record.rainYesterday)}</p>
  {record.conditions&&<p>{record.conditions}</p>}
  <ul>{record.measurements.map((row,i)=><li key={i}>{row.parameter}{row.sampleId&&' · '+stop.plannedBottles.find(bottle=>bottle.sample.id===row.sampleId)?.sample.identification} · {row.notApplicable?'Não se aplica':row.value+' '+row.unit}
   {row.measuredAt&&' · '+dateTime(row.measuredAt)} {row.author&&' · '+row.author.name}
  </li>)}</ul>
 </section>
}

const presets: FieldProfile['parameters']=[
 {name:'Cloro residual',unit:'mg/L',required:false,level:'SAMPLE'},
 {name:'pH',unit:'',required:false,level:'SAMPLE'},
 {name:'Fluoreto',unit:'mg/L',required:false,level:'SAMPLE'},
 {name:'Cor aparente',unit:'uH',required:false,level:'SAMPLE'},
 {name:'Turbidez',unit:'NTU',required:false,level:'SAMPLE'},
 {name:'Temperatura ambiente',unit:'°C',required:false,level:'POINT'},
 {name:'Temperatura da amostra em campo',unit:'°C',required:false,level:'SAMPLE'},
]
function ProfileEditor({lab,onClose}:{lab?:string;onClose:()=>void}){
 const [profiles,setProfiles]=useState<FieldProfile[]>([])
 const [type,setType]=useState('')
 const [rows,setRows]=useState<FieldProfile['parameters']>([])
 const [error,setError]=useState('')
 useEffect(()=>{fieldOperations.profiles(lab).then(setProfiles).catch(error=>setError(message(error)))},[lab])
 function edit(index:number,change:Partial<FieldProfile['parameters'][number]>){
  setRows(current=>current.map((row,i)=>i===index?{...row,...change}:row))
 }
 return <ActionForm title="Perfil de medições de campo" submitLabel="Salvar perfil" onClose={onClose} onSubmit={async()=>{
  await fieldOperations.saveProfile({collectionType:type,parameters:rows},lab)
 }}>
  <label className="field">Tipo de coleta<input value={type} list="field-profile-types" required maxLength={200}
   onChange={event=>{const name=event.target.value;setType(name);const profile=profiles.find(row=>row.collectionType===name);if(profile)setRows(profile.parameters)}}/></label>
  <datalist id="field-profile-types">{profiles.map(profile=><option key={profile.collectionType} value={profile.collectionType}/>)}</datalist>
  {error&&<p role="alert">{error}</p>}
  {rows.map((row,index)=><div className="collection-fields" key={index}>
   <label className="field">Parâmetro<input required value={row.name} onChange={e=>edit(index,{name:e.target.value})}/></label>
   <label className="field">Unidade<input value={row.unit} maxLength={30} onChange={e=>edit(index,{unit:e.target.value})}/></label>
   <label className="field">Vínculo<select value={row.level} onChange={e=>edit(index,{level:e.target.value==='POINT'?'POINT':'SAMPLE'})}>
    <option value="POINT">Ponto</option><option value="SAMPLE">Amostra</option>
   </select></label>
   <label><input type="checkbox" checked={row.required} onChange={e=>edit(index,{required:e.target.checked})}/> Obrigatório</label>
   <button className="text-button" type="button" onClick={()=>setRows(current=>current.filter((_,i)=>i!==index))}>Remover</button>
  </div>)}
  <div className="collection-actions">
   <button className="button" type="button" onClick={()=>setRows(current=>[...current,{name:'',unit:'',required:false,level:'POINT'}])}>Adicionar parâmetro</button>
   {!rows.length&&<button className="button" type="button" onClick={()=>setRows(presets)}>Usar parâmetros de água</button>}
  </div>
 </ActionForm>
}
