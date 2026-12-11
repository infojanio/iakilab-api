import { isPigmentSample } from '../services/pigment-analysis'
import { PigmentAnalysis } from '../components/PigmentAnalysis'
import { SoilAnalysis } from '../components/SoilAnalysis'
import { formatBottleNumber } from '../services/collection-routes'
import { conditionOptions, fieldDateTime, fieldOperations } from '../services/field-operations'
import { collectionRoutesService, type Collector, type RouteSummary } from '../services/collection-routes'
import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Printer } from 'lucide-react'
import { Heading, Modal, Panel, usePaths } from '../components/common'
import { SampleInspection } from '../components/SampleInspection'
import { SampleLabels } from '../components/SampleLabels'
import { useAuth } from '../context/AuthContext'
import { date } from '../data/demo'
import { samplesService, type BottleLabel } from '../services/resources'
import type { SampleDTO } from '../types/report'

export default function SampleDetail() {
 const { id } = useParams()
 const { base, demo } = usePaths()
 const { user } = useAuth()
 if (demo || !id) return <Navigate to={base + '/samples'} replace/>
 return <SampleDetailContent key={JSON.stringify([user?.id, user?.laboratoryId, id])}
  id={id} base={base} laboratoryId={user?.laboratoryId}/>
}

function SampleDetailContent({ id, base, laboratoryId }: { id: string; base: string; laboratoryId?: string }) {
 const [sample, setSample] = useState<SampleDTO>()
 const [error, setError] = useState('')
 const [printing, setPrinting] = useState(false)
 const [recollecting,setRecollecting]=useState(false)
 useEffect(() => {
  let active = true
  samplesService.byId(id, laboratoryId)
   .then(sample => { if (active) setSample(sample) })
   .catch(error => { if (active) setError(error.message) })
  return () => { active = false }
 }, [id, laboratoryId])

 const { state, hash, search } = useLocation()
 const code=new URLSearchParams(search).get('frasco')
 const [bottle,setBottle]=useState<BottleLabel>()
 const [bottleError,setBottleError]=useState('')
 useEffect(()=>{
  setBottle(undefined);setBottleError('')
  if(!code)return
  let active=true
  samplesService.bottle(code,laboratoryId).then(value=>{
   if(!active)return
   if(value.sampleId===id)setBottle(value)
   else setBottleError('O frasco informado pertence a outra amostra.')
  }).catch(()=>{if(active)setBottleError('Frasco indisponível no laboratório ativo.')})
  return()=>{active=false}
 },[code,id,laboratoryId])
 const loaded = Boolean(sample)
 useEffect(() => {
  if (!loaded || !['#inspecao','#analise','#recoleta','#pigmentos'].includes(hash)) return
  const section = document.getElementById(hash.slice(1))
  section?.focus({ preventScroll: true })
  section?.scrollIntoView({ block: 'start' })
 }, [hash, loaded])
 const orderPath = (state?.fromServiceOrder||state?.originOrder) && sample?.serviceOrderId
  ? base+'/service-orders/'+sample.serviceOrderId+'#proxima-acao' : undefined

 return <>
  <Link className="back-link" to={state?.fromCollectionRoute?base+'/collection-routes/'+state.fromCollectionRoute+(state.originOrder?'?'+new URLSearchParams({os:state.originOrder}):''):orderPath||base+'/samples'}>{state?.fromCollectionRoute?'Voltar à rota':orderPath?'Voltar à ordem de serviço':'Voltar às amostras'}</Link>
  <Heading title={sample?.identification || 'Detalhe da amostra'} description="Confira os dados da amostra e imprima a etiqueta de identificação." action={sample &&
   <button className="button" onClick={() => setPrinting(true)}><Printer size={16}/>Imprimir etiqueta</button>}/>
  {error ? <p role="alert" className="error">{error}</p> : sample ?
   <Panel><dl>
    <dt>Código da amostra</dt><dd>{sample.identification}</dd>
    {sample.externalIdentification&&<><dt>Identificação externa</dt><dd>{sample.externalIdentification}</dd></>}
    <dt>Tipo</dt><dd>{sample.type}</dd>
    <dt>Origem</dt><dd>{sample.origin || '—'}</dd>
    {sample.collectionPoint&&<><dt>Ponto de coleta</dt><dd>{sample.collectionPoint}</dd></>}
    {sample.property&&<><dt>Propriedade</dt><dd>{sample.property}</dd></>}
    {sample.plot&&<><dt>Talhão</dt><dd>{sample.plot}</dd></>}
    {sample.depth&&<><dt>Profundidade</dt><dd>{sample.depth}</dd></>}
    <dt>Coleta</dt><dd>{date(sample.collectedAt)}</dd>
    {!!sample.fieldBottles?.length&&<><dt>Frascos coletados em campo</dt><dd>
     {sample.fieldBottles.map(formatBottleNumber).join(', ')}
    </dd></>}
    <dt>Situação</dt><dd>{sample.inspectionDecision ? sample.status : 'Sem inspeção registrada'}</dd>
    {!sample.inspectionDecision&&<><dt>Situação cadastrada</dt><dd>{sample.status}</dd></>}
    {sample.serviceOrderId&&<><dt>Ordem de serviço</dt><dd><Link to={base+'/service-orders/'+sample.serviceOrderId}>Abrir OS</Link></dd></>}
    <dt>Análises</dt><dd>{sample.analyses.join(', ') || '—'}</dd>
   </dl></Panel> : <p role="status">Carregando amostra…</p>}
  {sample&&<SampleInspection sample={sample} laboratoryId={laboratoryId} routeId={state?.fromCollectionRoute} locatedBottle={bottle} bottleError={bottleError} originOrder={state?.originOrder||sample.serviceOrderId} onChange={setSample}/>}
  {sample && /^(solo|soil)\b/i.test(sample.type.trim()) && <SoilAnalysis sampleId={id} laboratoryId={laboratoryId}/>}
  {sample && isPigmentSample(sample.type) &&
   <div id="pigmentos" tabIndex={-1}><PigmentAnalysis laboratoryId={laboratoryId} sample={sample}/></div>}
  {sample?.serviceOrderId&&(sample.analysisResult||
   (state?.fromServiceOrder&&hash==='#inspecao'&&sample.inspectionDecision)||
   (state?.fromServiceOrder&&hash==='#recoleta'&&sample.recollectionResolvedAt))&&<p>
   <Link className="button primary" to={base+'/service-orders/'+sample.serviceOrderId+'#proxima-acao'}>Continuar na ordem de serviço</Link>
  </p>}
  {sample?.fieldVisits?.map(visit=><Panel key={visit.route.id} title="Campo e chegada">
   <p><Link to={base+'/collection-routes/'+visit.route.id}>{visit.route.name||'Rota de coleta'}</Link> · {visit.location}</p>
   {visit.fieldRecord&&<>
    <p>Coletador efetivo {visit.fieldRecord.collectorName} · Chuva no dia {conditionOptions[visit.fieldRecord.rainToday as keyof typeof conditionOptions]}
     {' · '}Dia anterior {conditionOptions[visit.fieldRecord.rainYesterday as keyof typeof conditionOptions]}</p>
    {visit.fieldRecord.conditions&&<p>{visit.fieldRecord.conditions}</p>}
    <ul>{visit.fieldRecord.measurements.filter(row=>!row.sampleId||row.sampleId===id).map((row,index)=><li key={index}>
     {row.parameter} · {row.notApplicable?'Não se aplica':row.value+' '+row.unit}
     {row.measuredAt&&' · '+fieldDateTime(row.measuredAt)} {row.author&&' · '+row.author.name}
    </li>)}</ul>
   </>}
   {visit.route.boxReceipt&&<p>Caixa recebida em {fieldDateTime(visit.route.boxReceipt.arrivedAt)} por {visit.route.boxReceipt.author?.name}
    {' · '}{visit.route.boxReceipt.condition} · {visit.route.boxReceipt.storage}
    {visit.route.boxReceipt.temperature!==undefined&&' · Temperatura da caixa '+visit.route.boxReceipt.temperature+' °C'}</p>}
  </Panel>)}
  {!!sample?.recollectionHistory?.length&&<div id="recoleta" tabIndex={-1}><Panel title="Histórico de recoleta" action={sample.inspectionDecision==='REJECTED'&&
   sample.recollectionHistory.at(-1)?.id===id&&!sample.recollectionResolvedAt&&
   <button className="button primary" onClick={()=>setRecollecting(true)}>Programar recoleta</button>}>
   <p>{sample.recollectionResolvedAt||sample.recollectionHistory.some(row=>row.id!==sample.recollectionHistory?.[0]?.id&&
    (row.inspectionDecision==='ACCEPTED'||row.inspectionDecision==='ACCEPTED_WITH_RESERVATION'))?'Recoleta resolvida':'Recoleta pendente'}</p>
   <ol>{sample.recollectionHistory.map((item,index)=><li key={item.id}>
    {index===0?'Original':'Tentativa '+index} · {item.id===id?item.identification:item.inspectionDecision?
     <Link to={base+'/samples/'+item.id}>{item.identification}</Link>:item.identification}
    {item.routeId&&<> · <Link to={base+'/collection-routes/'+item.routeId}>Ver rota</Link></>}
    {item.inspectionReason&&' · '+item.inspectionReason}
   </li>)}</ol>
  </Panel></div>}
  {recollecting&&<RecollectionForm id={id} base={base} lab={laboratoryId} onClose={()=>setRecollecting(false)}/>}

  {sample && printing && <SampleLabels ids={[sample.id]} laboratoryId={laboratoryId} onClose={() => setPrinting(false)}/>}
 </>
}


function RecollectionForm({id,base,lab,onClose}:{id:string;base:string;lab?:string;onClose:()=>void}){
 const navigate=useNavigate()
 const [existing,setExisting]=useState(false)
 const [month,setMonth]=useState(()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date()).slice(0,7))
 const [routes,setRoutes]=useState<RouteSummary[]>([])
 const [collectors,setCollectors]=useState<Collector[]>([])
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 useEffect(()=>{collectionRoutesService.collectors(lab).then(setCollectors).catch(error=>setError(error.message))},[lab])
 useEffect(()=>{
  if(existing)collectionRoutesService.list(month,lab).then(rows=>setRoutes(rows.filter(row=>!row.dispatchedAt)))
   .catch(error=>setError(error.message))
 },[existing,month,lab])
 return <Modal title="Programar recoleta" onClose={()=>{if(!busy)onClose()}}>
  <form onSubmit={async event=>{
   event.preventDefault()
   if(busy)return
   setBusy(true);setError('')
   const form=new FormData(event.currentTarget)
   try{
    const result=await fieldOperations.recollect(id,existing?{routeId:form.get('routeId')}:
     {plannedDate:form.get('plannedDate'),collectorId:form.get('collectorId')},lab)
    navigate(base+'/collection-routes/'+result.routeId)
   }catch(error){setError(error instanceof Error?error.message:'Não foi possível programar a recoleta.')}
   finally{setBusy(false)}
  }}>
   <fieldset disabled={busy}>
    <label><input type="checkbox" checked={existing} onChange={event=>setExisting(event.target.checked)}/> Usar rota planejada</label>
    {existing?<>
     <label className="field">Mês<input type="month" value={month} onChange={event=>{if(event.target.value)setMonth(event.target.value)}}/></label>
     <label className="field">Rota<select name="routeId" required><option value="">Selecione</option>
      {routes.map(route=><option key={route.id} value={route.id}>{date(route.plannedDate)} · {route.name||route.collector}</option>)}
     </select></label>
    </>:<>
     <label className="field">Data planejada<input name="plannedDate" type="date" required/></label>
     <label className="field">Coletador<select name="collectorId" required><option value="">Selecione</option>
      {collectors.map(collector=><option key={collector.id} value={collector.id}>{collector.name}</option>)}
     </select></label>
    </>}
    {error&&<p className="error" role="alert">{error}</p>}
    <button className="button primary" disabled={busy}>Programar recoleta</button>
   </fieldset>
  </form>
 </Modal>
}
