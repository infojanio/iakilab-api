import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'
import { collectionRoutesService, formatBottleNumber, type Collector, type Outcome, type Route, type Stop } from '../services/collection-routes'
import { conditionOptions, fieldOperations, type FieldProfile, type Measurement } from '../services/field-operations'
import { ordersService } from '../services/service-orders'
import { Modal } from './common'

export type OrderFieldPoint = {route:Route;stop:Stop}

export function OrderFieldBatch({orderId,points,lab,onClose,onSaved}:{
 orderId:string;points:OrderFieldPoint[];lab?:string;onClose:()=>void;onSaved:()=>void
}) {
 const {user}=useAuth()
 const [profiles,setProfiles]=useState<FieldProfile[]>()
 const [collectors,setCollectors]=useState<Collector[]>()
 const [selected,setSelected]=useState(()=>new Set(points.slice(0,100).map(({stop})=>stop.id)))
 const [exceptions,setExceptions]=useState<Record<string,Outcome>>({})
 const [partial,setPartial]=useState<Record<string,string[]>>({})
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [loadError,setLoadError]=useState('')
 const [retry,setRetry]=useState(0)
 useEffect(()=>{
  let active=true
  setLoadError('')
  Promise.all([fieldOperations.profiles(lab),collectionRoutesService.collectors(lab)])
   .then(([profiles,collectors])=>{if(active){setProfiles(profiles);setCollectors(collectors)}})
   .catch(error=>{if(active)setLoadError(error.message)})
  return()=>{active=false}
 },[lab,retry])
 const selectedPoints=points.filter(({stop})=>selected.has(stop.id))
 const keyOf=(bottle:Stop['plannedBottles'][number])=>bottle.sample.id+':'+bottle.number
 const picked=(stop:Stop)=>exceptions[stop.id]==='NOT_COLLECTED'?[]:stop.plannedBottles.filter(bottle=>
  exceptions[stop.id]!=='PARTIAL'||(partial[stop.id]??[]).includes(keyOf(bottle)))
 const required=selectedPoints.flatMap(({route,stop})=>exceptions[stop.id]==='NOT_COLLECTED'?[]:
  (profiles?.find(p=>p.collectionType===stop.collectionType)?.parameters??[])
   .filter(parameter=>parameter.required).flatMap(parameter=>
    (parameter.level==='POINT'?[undefined]:[...new Map(picked(stop).map(({sample})=>[sample.id,sample])).values()])
     .map(sample=>({route,stop,parameter,sample,key:JSON.stringify([stop.id,parameter.name,sample?.id])}))))
 const usesCollectionTime=selectedPoints.some(({stop})=>exceptions[stop.id]!=='NOT_COLLECTED')
 async function save(event:FormEvent<HTMLFormElement>) {
  event.preventDefault()
  if(busy||!profiles||!collectors||!selected.size)return
  const form=new FormData(event.currentTarget)
  const read=(key:string)=>String(form.get(key)??'').trim()
  const invalid=selectedPoints.find(({stop})=>exceptions[stop.id]==='PARTIAL'&&
   (!picked(stop).length||picked(stop).length===stop.plannedBottles.length))
  if(invalid){setError('Selecione somente os frascos coletados em '+invalid.stop.location+'.');return}
  const entries=selectedPoints.map(({route,stop})=>{
   const outcome=exceptions[stop.id]??'COLLECTED'
   const collectedAt=outcome==='NOT_COLLECTED'?undefined:new Date(read('time.'+stop.id)||read('collectedAt')).toISOString()
   return {routeId:route.id,stopId:stop.id,input:{
    outcome,collectedAt,reason:read('reason.'+stop.id)||undefined,observations:read('observations')||undefined,
    bottles:picked(stop).map(({sample,number})=>({sampleId:sample.id,number})),
    fieldRecord:{
     collectorId:read('collectorId')||route.collectorId||user?.id,conditions:read('conditions')||undefined,
     rainToday:read('rainToday'),rainYesterday:read('rainYesterday'),
     measurements:required.filter(row=>row.stop.id===stop.id).map<Measurement>(({parameter,sample,key})=>({
      parameter:parameter.name,sampleId:sample?.id,value:read('value.'+key),measuredAt:collectedAt,
      equipmentId:read('device.'+key)||undefined,
     })),
    },
   }}
  })
  setError('');setBusy(true)
  try { await ordersService.executeFieldBatch(orderId,entries,lab);onSaved() }
  catch(error) { setError(error instanceof Error?error.message:'Não foi possível registrar a execução.') }
  finally { setBusy(false) }
 }
 const samples=new Set(selectedPoints.flatMap(({stop})=>picked(stop).map(({sample})=>sample.id))).size
 return <Modal title="Registrar coleta" onClose={()=>{if(!busy)onClose()}}>
  <form className="collection-form" onSubmit={save}>
   <p>{selectedPoints.length} ponto(s) · {samples} amostra(s). Informe os dados comuns e ajuste apenas as exceções.</p>
   {loadError?<p role="alert" className="error">{loadError} <button className="text-button" type="button" onClick={()=>setRetry(value=>value+1)}>Tentar novamente</button></p>:
    !profiles&&<p role="status">Carregando parâmetros e coletores…</p>}
   <fieldset className="collection-form" disabled={busy||!profiles||!collectors}>
    <div className="collection-fields">
     {usesCollectionTime&&<label className="field">Data e hora da coleta<input name="collectedAt" type="datetime-local" required/></label>}
     <label className="field">Coletador<select name="collectorId">
      <option value="">Usar o coletador de cada rota</option>
      {collectors?.map(collector=><option key={collector.id} value={collector.id}>{collector.name}</option>)}
     </select></label>
    </div>
    <details>
     <summary>Condições e observações</summary>
     <label className="field">Condições da coleta<input name="conditions" maxLength={500}/></label>
     <div className="collection-fields">{[['rainToday','Chuva no dia'],['rainYesterday','Chuva no dia anterior']].map(([name,label])=>
      <label key={name} className="field">{label}<select name={name} defaultValue="UNKNOWN">
       {Object.entries(conditionOptions).map(([value,text])=><option key={value} value={value}>{text}</option>)}
      </select></label>)}</div>
     <label className="field">Observações<textarea name="observations" maxLength={2000}/></label>
    </details>
    <fieldset>
     <legend>Pontos selecionados</legend>
     {points.length>100&&<p>Até 100 pontos por registro. Os demais continuam pendentes.</p>}
     {points.map(({route,stop})=>{
      const marked=selected.has(stop.id)
      const outcome=exceptions[stop.id]??'COLLECTED'
      return <div className="preparation-record" key={stop.id}>
       <label className="preparation-choice">
        <input type="checkbox" checked={marked} disabled={!marked&&selected.size>=100}
         onChange={event=>{const checked=event.target.checked;setSelected(current=>{
          const next=new Set(current)
          if(checked)next.add(stop.id)
          else next.delete(stop.id)
          return next
         })}}/> {stop.location} · {route.name||'Rota de coleta'}
       </label>
       {marked&&<details open={outcome!=='COLLECTED'||undefined}>
        <summary>{outcome==='COLLECTED'?'Todos os frascos coletados · ajustar se houver exceção':
         outcome==='PARTIAL'?'Coleta parcial':'Coleta não realizada'}</summary>
        <label className="field">Resultado<select value={outcome} onChange={event=>
         setExceptions(current=>({...current,[stop.id]:event.target.value as Outcome}))}>
         <option value="COLLECTED">Todos os frascos coletados</option>
         <option value="PARTIAL" disabled={stop.plannedBottles.length<2}>Coleta parcial</option>
         <option value="NOT_COLLECTED">Coleta não realizada</option>
        </select></label>
        {outcome==='PARTIAL'&&<fieldset><legend>Frascos coletados</legend>
         {stop.plannedBottles.map(bottle=>{
          const key=keyOf(bottle)
          return <label className="preparation-choice" key={key}>
           <input type="checkbox" checked={(partial[stop.id]??[]).includes(key)} onChange={event=>{
            const checked=event.target.checked
            setPartial(current=>({...current,[stop.id]:checked?[...(current[stop.id]??[]),key]:(current[stop.id]??[]).filter(value=>value!==key)}))
           }}/> {bottle.sample.identification} · {formatBottleNumber(bottle.number)}
          </label>
         })}
        </fieldset>}
        {outcome!=='COLLECTED'&&<label className="field">Motivo<input name={'reason.'+stop.id} required maxLength={1000}/></label>}
        {outcome!=='NOT_COLLECTED'&&<label className="field">Horário específico deste ponto (opcional)
         <input type="datetime-local" name={'time.'+stop.id}/></label>}
       </details>}
      </div>
     })}
    </fieldset>
    {required.length>0&&<fieldset>
     <legend>Medições obrigatórias</legend>
     {required.map(({route,stop,parameter,sample,key})=>{
      const devices=route.dispatchEvidence?.devices.filter(device=>
       device.parameters?.some(item=>item.parameter.toLowerCase()===parameter.name.toLowerCase()))??[]
      return <div className="collection-fields" key={key}>
       <label className="field">{[stop.location,sample?.identification,parameter.name,parameter.unit].filter(Boolean).join(' · ')}
        <input name={'value.'+key} required inputMode="decimal" pattern="[+-]?[0-9]{1,9}([.,][0-9]{1,8})?"/></label>
       {devices.length>0&&<label className="field">Equipamento utilizado<select name={'device.'+key}>
        <option value="">Selecione, quando aplicável</option>
        {devices.map(device=><option key={device.id} value={device.id}>{device.code} · {device.name}</option>)}
       </select></label>}
      </div>
     })}
    </fieldset>}
   </fieldset>
   {error&&<p role="alert" className="error">{error}</p>}
   <div className="modal-actions">
    <button type="button" className="button" disabled={busy} onClick={onClose}>Cancelar</button>
    <button className="button primary" disabled={busy||!profiles||!collectors||!selected.size}>{busy?'Registrando…':'Registrar coleta'}</button>
   </div>
  </form>
 </Modal>
}
