import { useEffect, useState, type FormEvent } from 'react'
import { Modal } from './common'
import { date } from '../data/demo'
import { collectionRoutesService, type Route, type RouteSummary } from '../services/collection-routes'

export function OrderRouteSamples({laboratoryId, initialRouteId, onLink, onClose}: {
 laboratoryId?: string
 initialRouteId?: string
 onLink: (routeId: string, sampleIds: string[]) => Promise<void>
 onClose: () => void
}) {
 const [month,setMonth]=useState(()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date()).slice(0,7))
 const [routes,setRoutes]=useState<RouteSummary[]>()
 const [routeId,setRouteId]=useState(initialRouteId||'')
 const [route,setRoute]=useState<Route>()
 const [selected,setSelected]=useState<string[]>([])
 const [listError,setListError]=useState('')
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)

 useEffect(()=>{
  let active=true
  collectionRoutesService.list(month,laboratoryId).then(data=>{if(active)setRoutes(data)})
   .catch(error=>{if(active)setListError(error.message)})
  return()=>{active=false}
 },[laboratoryId,month])

 useEffect(()=>{
  if(!routeId)return
  let active=true
  collectionRoutesService.detail(routeId,laboratoryId).then(data=>{if(active)setRoute(data)})
   .catch(error=>{if(active)setError(error.message)})
  return()=>{active=false}
 },[laboratoryId,routeId])

 const candidates = new Map<string,{code:string;external:string|null;point:string;collected:boolean}>()
 route?.stops.forEach(stop=>stop.plannedBottles.forEach(({sample,collected})=>{
  if(sample.active===false||sample.serviceOrderId||(!collected&&stop.outcome!==null))return
  if(!candidates.has(sample.id)||collected) candidates.set(sample.id,{
   code:sample.identification,external:sample.externalIdentification,
   point:[stop.location,stop.locality].filter(Boolean).join(' · '),collected,
  })
 }))

 function chooseRoute(id:string) {
  setRouteId(id)
  setRoute(undefined)
  setSelected([])
  setError('')
 }

 async function submit(event:FormEvent<HTMLFormElement>) {
  event.preventDefault()
  if(!route||!selected.length||busy)return
  setBusy(true)
  setError('')
  try {
   await onLink(route.id,selected)
   onClose()
  } catch(error) {
   setError(error instanceof Error?error.message:'Não foi possível vincular as amostras.')
  } finally {setBusy(false)}
 }

 return <Modal title="Vincular rota existente" onClose={()=>{if(!busy)onClose()}}>
  <form onSubmit={submit}>
   <p>Escolha a rota e marque as amostras que pertencem a esta OS.</p>
   <fieldset disabled={busy} className="order-link-fields">
    <div className="form-grid">
     <label className="field">Mês da rota
      <input type="month" value={month} onChange={event=>{
       if(!event.target.value||event.target.value===month)return
       setRoutes(undefined);setListError('');chooseRoute('');setMonth(event.target.value)
      }}/>
     </label>
     <label className="field">Rota
      <select value={routeId} onChange={event=>chooseRoute(event.target.value)}>
       <option value="">{routes?'Selecione uma rota':'Carregando rotas…'}</option>
       {routeId&&!routes?.some(row=>row.id===routeId)&&<option value={routeId}>{route?.name||'Rota selecionada'}</option>}
       {routes?.map(row=><option key={row.id} value={row.id}>{date(row.plannedDate)} · {row.name||'Rota de coleta'} · {row.collector}</option>)}
      </select>
     </label>
    </div>
    {listError&&<p className="error" role="alert">{listError}</p>}
    {routes?.length===0&&!routeId&&<p>Nenhuma rota no mês selecionado.</p>}
    {routeId&&!route&&!error&&<p role="status">Carregando amostras da rota…</p>}
    {route&&(candidates.size?<ul className="order-link-samples">
     {[...candidates].map(([id,sample])=><li key={id}>
      <label><input type="checkbox" checked={selected.includes(id)} onChange={event=>{
       const checked=event.target.checked
       setSelected(current=>checked?[...current,id]:current.filter(value=>value!==id))
      }}/>
       <span><strong>{sample.code}</strong>{sample.external&&' · '+sample.external}
        <span>{sample.point} · {sample.collected?'Coletada':'Prevista'}</span>
       </span>
      </label>
     </li>)}
    </ul>:<p>Nenhuma amostra disponível para vínculo nesta rota.</p>)}
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="modal-actions">
     <button type="button" className="button" onClick={onClose}>Cancelar</button>
     <button type="submit" className="button primary" disabled={!selected.length||selected.length>500}>
      {busy?'Vinculando…':`Vincular rota (${selected.length})`}
     </button>
    </div>
   </fieldset>
  </form>
 </Modal>
}
