import { useAuth } from '../context/AuthContext'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Modal, usePaths } from './common'
import { EventDetails, LotDetails, PreparationCatalog, eventNames, type PreparationEditor } from './PreparationCatalog'
import { bottleAssignmentKey, preparationService, type Assignment, type Device, type Evaluation, type Issue, type Preparation } from '../services/collection-preparation'
import { collectionRoutesService, dispatchLabels, formatBottleNumber, type Route } from '../services/collection-routes'
import { fieldDateTime } from '../services/field-operations'

const issueLabel = { BLOCK:'Bloqueio', WARN:'Alerta', INFO:'Condição' }
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Não foi possível concluir a operação.'
const empty: Preparation = { deviceIds: [], assignments: [] }

function deviceRestriction(device:Device) {
 const state=device.state
 if(device.profile?.usage==='LABORATORY')return 'Uso exclusivo no laboratório'
 if(!device.active||state?.operational==='INACTIVE')return 'Cadastro inativo'
 if(state?.operational==='IN_USE')return 'Em uso · devolução pendente'
 if(state?.operational==='MAINTENANCE')return 'Em manutenção'
 if(state?.operational==='UNAVAILABLE')return 'Indisponível · liberação pendente'
 if(!state?.blocking)return undefined
 if(state.calibrationStatus==='MISSING')return 'Calibração obrigatória pendente'
 if(state.calibrationStatus==='EXPIRED')return 'Calibração vencida'
 if(state.verificationPending)return 'Verificação pendente'
 if(state.maintenancePending)return 'Manutenção pendente'
 return 'Controle metrológico pendente'
}

function Issues({ rows, subject = false }: { rows: Issue[]; subject?: boolean }) {
 return rows.length > 0 && <ul>{rows.map((row,index) => <li key={index}>
  <strong>{issueLabel[row.action]}</strong> · {subject && row.subject + ' · '}{row.reason}
 </li>)}</ul>
}

export function PreparationHistory({ snapshot, route, lab }: { snapshot?: Evaluation | null; route: Route; lab?: string }) {
 const { base } = usePaths()
 if (!snapshot) return <p>Rastreabilidade de equipamentos e lotes · Não registrado</p>
 const codes = new Map(snapshot.lots.map(lot => [lot.id,lot.code]))
 return <section className="preparation-record">
  <p>Condições avaliadas em {fieldDateTime(snapshot.evaluatedAt)}</p>
  <Issues rows={snapshot.issues.filter(issue => issue.action !== 'INFO')} subject/>
  <h3>Equipamentos</h3>
  {!snapshot.devices.length && <p>Nenhum equipamento selecionado.</p>}
  {snapshot.devices.map(device => <details className="preparation-record" key={device.id}>
   <summary>{device.code} · {device.name} · {device.conditions.length ? 'Com pendências' : 'Sem pendências'}</summary>
   <p><Link to={base+'/equipment/'+device.id+'?tab=usage'}>Consultar retiradas e devoluções</Link></p>
   <p>{device.type}{device.serial && ' · Série '+device.serial}</p>
   <Issues rows={device.conditions}/>
   {[device.calibration,device.adjustment,device.verification,device.postAdjustmentVerification]
    .filter((row,index,rows) => row && rows.findIndex(item => item?.id === row.id) === index).map(event => event && <details
     className="preparation-record" key={event.id} id={'evento-'+event.id}>
     <summary>{eventNames[event.kind]} · {fieldDateTime(event.occurredAt)}
      {event.id === device.postAdjustmentVerification?.id && ' · Pós-ajuste'}
     </summary>
     <EventDetails event={event} lab={lab}/>
    </details>)}
  </details>)}
  <h3>Lotes de preparo</h3>
  {!snapshot.lots.length && <p>Nenhum lote selecionado.</p>}
  {snapshot.lots.map(lot => {
   const conditions = [...new Map(snapshot.bottles.filter(bottle => bottle.lotId === lot.id)
    .flatMap(bottle => bottle.conditions).map(issue => [issue.action+issue.condition,issue])).values()]
   return <details className="preparation-record" key={lot.id} id={'lote-'+lot.id}>
    <summary>{lot.code} · {lot.bottleType} · {lot.assigned} frasco(s) · {conditions.length ? 'Com pendências' : 'Sem pendências'}</summary>
    <LotDetails lot={lot}/>
    <Issues rows={conditions}/>
   </details>
  })}
  <details className="preparation-record">
   <summary>Frascos por ponto ({snapshot.bottles.length})</summary>
   {route.stops.map(stop => {
    const bottles = snapshot.bottles.filter(bottle => bottle.stopId === stop.id)
    return bottles.length > 0 && <details key={stop.id}>
     <summary>{stop.location} ({bottles.length})</summary>
     <ul>{bottles.map(bottle => <li key={bottleAssignmentKey(bottle)}>
      Amostra {bottle.sample} · Frasco {formatBottleNumber(bottle.number)} · Lote {codes.get(bottle.lotId ?? '') || 'Não registrado'}
      <Issues rows={bottle.conditions}/>
     </li>)}</ul>
    </details>
   })}
  </details>
 </section>
}

function plannedBottles(route: Route) {
 return route.stops.map(stop => ({
  stop, bottles: stop.plannedBottles.length ? stop.plannedBottles.map(bottle => ({
   stopId:stop.id, sampleId:bottle.sample.id, number:bottle.number, sample:bottle.sample.identification,
  })) : stop.sampleId ? Array.from({length:stop.bottles},(_,index) => ({
   stopId:stop.id, sampleId:stop.sampleId, number:index+1, sample:stop.sampleCode,
  })) : [],
 }))
}

export function RouteDispatch({ route, lab, onClose, onSaved }: { route: Route; lab?: string; onClose: () => void; onSaved: (route: Route) => void }) {
 const [catalog,setCatalog] = useState<Awaited<ReturnType<typeof preparationService.catalog>>>()
 const [catalogError,setCatalogError]=useState('')
 const [catalogRetry,setCatalogRetry]=useState(0)
 const [selection,setSelection] = useState(route.preparation ?? empty)
 const [evaluation,setEvaluation] = useState<Evaluation>()
 const [evaluating,setEvaluating] = useState(true)
 const [pending,setPending] = useState(false)
 const [batch,setBatch] = useState('')
 const [error,setError] = useState('')
 const [status,setStatus] = useState('')
 const [repair,setRepair] = useState<PreparationEditor>()
 const {user}=useAuth()
 const {base}=usePaths()
 async function returnToDispatch() {
  try { setCatalog(await preparationService.catalog(lab)) }
  catch (reason) { change({ ...selection }); setError(errorText(reason)); setRepair(undefined); return }
  change({ ...selection })
  setRepair(undefined)
 }
 const groups = plannedBottles(route)
 const bottles=groups.flatMap(group=>group.bottles)
 const assignments = new Map(selection.assignments.map(row => [bottleAssignmentKey(row),row]))
 useEffect(() => {
  let active = true
  setCatalogError('')
  preparationService.catalog(lab).then(data => { if (active) setCatalog(data) })
   .catch(reason => { if (active) setCatalogError(errorText(reason)) })
  return () => { active = false }
 },[lab,catalogRetry])
 useEffect(() => {
  let active = true
  const timer = window.setTimeout(() => {
   preparationService.preview(route.id,selection,lab).then(data => { if (active) setEvaluation(data) })
    .catch(reason => { if (active) setError(errorText(reason)) })
    .finally(() => { if (active) setEvaluating(false) })
  },200)
  return () => { active = false; window.clearTimeout(timer) }
 },[route.id,selection,lab])
 function change(data: Preparation) {
  setSelection(data)
  setEvaluation(undefined)
  setEvaluating(true)
  setError('')
  setStatus('')
 }
 function assign(bottles: Omit<Assignment,'lotId'>[], lotId: string) {
  const updated = new Map(assignments)
  for (const {stopId,sampleId,number} of bottles) {
   const row = {stopId,sampleId,number}
   const key = bottleAssignmentKey(row)
   if (lotId) updated.set(key,{...row,lotId})
   else updated.delete(key)
  }
  change({ ...selection, assignments:[...updated.values()] })
 }
 async function savePreparation() {
  setPending(true)
  setError('')
  try {
   setEvaluation(await preparationService.save(route.id,selection,lab))
   onSaved({ ...route, preparation: selection })
   setStatus('Preparação salva para esta rota.')
  } catch (reason) { setError(errorText(reason)) } finally { setPending(false) }
 }
 async function dispatch(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  if (pending || !evaluation) return
  const form = new FormData(event.currentTarget)
  const items = Object.fromEntries(Object.keys(dispatchLabels).map(key => [key,String(form.get(key) ?? '').trim()]).filter(([,item]) => item))
  if (bottles.length && form.has('checkedBottles')) items.bottles = bottles.length+' frasco(s) conferido(s)'
  if (!Object.keys(items).length && !selection.deviceIds.length && !selection.assignments.length) {
   setError('Informe os itens entregues, os equipamentos ou os lotes utilizados.')
   return
  }
  setPending(true)
  setError('')
  try { onSaved(await collectionRoutesService.dispatch(route.id,{...items,preparation:selection},lab)); onClose() }
  catch (reason) {
   setError(errorText(reason))
   try { setEvaluation(await preparationService.preview(route.id,selection,lab)) } catch { setEvaluation(undefined) }
  } finally { setPending(false) }
 }
 const blocked = evaluation?.issues.some(issue => issue.action === 'BLOCK')
 const lotOptions = catalog?.lots.filter(lot => lot.stage !== 'DRAFT' && lot.stage !== 'REVERSED').map(lot => <option key={lot.id} value={lot.id}>{lot.code} · {lot.bottleType}</option>)
 return <Modal title="Conferir preparo e registrar saída" onClose={repair?()=>void returnToDispatch():onClose}>
  {repair&&<PreparationCatalog lab={lab} canConfigure={user?.role==='ADMIN'} inline initialEditor={repair} onClose={()=>void returnToDispatch()}/>}
  <div hidden={Boolean(repair)}>
  <form className="collection-form" onSubmit={dispatch}>
   {catalogError&&<p role="alert" className="error">{catalogError} <button type="button" className="text-button" onClick={()=>setCatalogRetry(value=>value+1)}>Recarregar catálogo</button></p>}
   {!!evaluation?.expectedParameters?.length && <p>Parâmetros previstos · {evaluation.expectedParameters.join(', ')}</p>}
   <fieldset disabled={pending || !catalog} className="collection-form">
    <legend>{route.name||'Rota de coleta'}</legend>
    <p>{route.stops.length} ponto(s) · {bottles.length} frasco(s). A saída será registrada para a rota inteira.</p>
    <fieldset>
     <legend>Equipamentos</legend>
     {!catalog&&!catalogError&&<p role="status">Carregando equipamentos…</p>}
     {catalog?.devices.length===0&&<p>Nenhum equipamento cadastrado neste laboratório.</p>}
     {catalog&&catalog.devices.length>0&&<div className="table-wrap"><table className="dispatch-equipment">
      <thead><tr><th scope="col">Levar</th><th scope="col">Equipamento</th><th scope="col">Disponibilidade</th></tr></thead>
      <tbody>{[...catalog.devices].sort((a,b)=>Number(Boolean(deviceRestriction(a)))-Number(Boolean(deviceRestriction(b)))).map(device=>{
       const restriction=deviceRestriction(device)
       const checked=selection.deviceIds.includes(device.id)
       return <tr key={device.id}>
        <td><input type="checkbox" aria-label={'Levar '+device.name} disabled={!checked&&Boolean(restriction)}
         checked={checked} onChange={event=>change({...selection,deviceIds:event.target.checked?
          [...selection.deviceIds,device.id]:selection.deviceIds.filter(id=>id!==device.id)})}/></td>
        <th scope="row">{device.name}<small className="cell-sub">{device.code} · {device.type}</small></th>
        <td>{restriction?<Link target="_blank" rel="noopener" to={base+'/equipment/'+device.id+(device.state?.operational==='IN_USE'?'?tab=usage':'')}>
         {restriction}</Link>:'Disponível'}</td>
       </tr>
      })}</tbody>
     </table></div>}
     {catalog&&user?.role==='ADMIN'&&<button type="button" className="button small" onClick={()=>setRepair({kind:'device'})}>Cadastrar equipamento</button>}
    </fieldset>
    <fieldset>
     <legend>Frascos</legend>
     <p>{assignments.size} de {bottles.length} frascos com lote vinculado.</p>
     {!!bottles.length&&<label className="preparation-choice"><input type="checkbox" name="checkedBottles" required/>
      Conferi os {bottles.length} frascos previstos para a rota
     </label>}
     <div className="collection-actions">
      <label className="field">Lote de preparo<select value={batch} onChange={event => setBatch(event.target.value)}>
       <option value="">Selecione o lote, se aplicável</option>{lotOptions}
      </select></label>
      <button type="button" className="button small" disabled={!batch||!bottles.length} onClick={() => assign(bottles,batch)}>Aplicar a todos os frascos</button>
     </div>
     <details className="preparation-record">
      <summary>Usar lotes diferentes ou corrigir atribuições</summary>
      <button type="button" className="button small" onClick={()=>setRepair({kind:'lot'})}>Preparar lote</button>
      {groups.filter(group => group.bottles.length).map(({stop,bottles}) => <details className="preparation-record" key={stop.id}>
       <summary>{stop.location} · {bottles.filter(bottle => assignments.has(bottleAssignmentKey(bottle))).length}/{bottles.length} com lote</summary>
       <button type="button" className="button small" disabled={!batch} onClick={() => assign(bottles,batch)}>Aplicar lote ao ponto</button>
       {bottles.map(bottle => <label className="field" key={bottleAssignmentKey(bottle)}>
        {bottle.sample} · Frasco {formatBottleNumber(bottle.number)}
        <select value={assignments.get(bottleAssignmentKey(bottle))?.lotId ?? ''} onChange={event => assign([bottle],event.target.value)}>
         <option value="">Sem lote</option>{lotOptions}
        </select>
       </label>)}
      </details>)}
     </details>
    </fieldset>
    <label className="field">Caixa usada no transporte<input name="cooler" maxLength={200}/></label>
    <details>
     <summary>Outros materiais e observações</summary>
     <div className="collection-fields">
      {Object.entries(dispatchLabels).filter(([key])=>key!=='cooler'&&(key!=='bottles'||!bottles.length)).map(([key,label])=><label key={key} className="field">
       {key==='devices'?'Outros equipamentos':label}<input name={key} maxLength={200}/>
      </label>)}
     </div>
    </details>
   </fieldset>
   {evaluating && <p role="status">Avaliando condições…</p>}
   {blocked&&<section role="alert">
    <strong>Saída bloqueada. Regularize as pendências para confirmar.</strong>
    <Issues rows={evaluation?.issues.filter(issue=>issue.action==='BLOCK').slice(0,5)??[]} subject/>
    <div className="collection-actions">
     {catalog?.devices.flatMap(device=>{
      const snapshot=evaluation?.devices.find(row=>row.id===device.id)
      const issue=snapshot?.conditions.find(row=>row.action==='BLOCK')
      if(!issue)return []
      const target:PreparationEditor=issue.condition==='DEVICE_INACTIVE'?{kind:'device',device}:{
       kind:'event',device,eventKind:issue.condition.startsWith('CALIBRATION')?'CALIBRATION':'VERIFICATION',
       adjustmentId:issue.condition==='POST_ADJUSTMENT'?snapshot?.adjustment?.id:undefined,
      }
      return [<button key={device.id} type="button" className="button small" onClick={()=>setRepair(target)}>Regularizar {device.code}</button>]
     })}
     {catalog?.lots.filter(lot=>!catalog.stockEnabled&&(!lot.stage||lot.stage==='LEGACY')&&evaluation?.bottles.some(bottle=>bottle.lotId===lot.id&&bottle.conditions.some(issue=>issue.action==='BLOCK'))).map(lot=>
      <button key={lot.id} type="button" className="button small" onClick={()=>setRepair({kind:'lot',lot})}>Regularizar lote {lot.code}</button>)}
    </div>
   </section>}
   {evaluation && <details><summary>Ver conferência e rastreabilidade do preparo</summary>
    <PreparationHistory snapshot={evaluation} route={route} lab={lab}/></details>}
   {error && <p className="error" role="alert">{error}</p>}
   {status && <p role="status">{status}</p>}
   <div className="collection-actions">
    <button type="button" className="button" disabled={pending} onClick={onClose}>Cancelar</button>
    <button type="button" className="button" disabled={pending || evaluating || !evaluation} onClick={() => void savePreparation()}>Salvar preparação</button>
    <button className="button primary" disabled={pending || evaluating || !evaluation || blocked || !catalog}>Confirmar saída</button>
   </div>
  </form>
  </div>
 </Modal>
}
