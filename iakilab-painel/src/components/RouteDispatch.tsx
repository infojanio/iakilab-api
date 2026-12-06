import { useAuth } from '../context/AuthContext'
import { useEffect, useState, type FormEvent } from 'react'
import { Modal } from './common'
import { EventDetails, LotDetails, PreparationCatalog, eventNames, type PreparationEditor } from './PreparationCatalog'
import { bottleAssignmentKey, preparationService, type Assignment, type Evaluation, type Issue, type Preparation } from '../services/collection-preparation'
import { collectionRoutesService, dispatchLabels, formatBottleNumber, type Route } from '../services/collection-routes'
import { fieldDateTime } from '../services/field-operations'

const issueLabel = { BLOCK:'Bloqueio', WARN:'Alerta', INFO:'Condição' }
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Não foi possível concluir a operação.'
const empty: Preparation = { deviceIds: [], assignments: [] }

function Issues({ rows, subject = false }: { rows: Issue[]; subject?: boolean }) {
 return rows.length > 0 && <ul>{rows.map((row,index) => <li key={index}>
  <strong>{issueLabel[row.action]}</strong> · {subject && row.subject + ' · '}{row.reason}
 </li>)}</ul>
}

export function PreparationHistory({ snapshot, route, lab }: { snapshot?: Evaluation | null; route: Route; lab?: string }) {
 if (!snapshot) return <p>Rastreabilidade de aparelhos e lotes · Não registrado</p>
 const codes = new Map(snapshot.lots.map(lot => [lot.id,lot.code]))
 return <section className="preparation-record">
  <p>Condições avaliadas em {fieldDateTime(snapshot.evaluatedAt)}</p>
  <Issues rows={snapshot.issues.filter(issue => issue.action !== 'INFO')} subject/>
  <h3>Aparelhos</h3>
  {!snapshot.devices.length && <p>Nenhum aparelho selecionado.</p>}
  {snapshot.devices.map(device => <details className="preparation-record" key={device.id}>
   <summary>{device.code} · {device.name} · {device.conditions.length ? 'Com pendências' : 'Sem pendências'}</summary>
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
 const [selection,setSelection] = useState(route.preparation ?? empty)
 const [evaluation,setEvaluation] = useState<Evaluation>()
 const [evaluating,setEvaluating] = useState(true)
 const [pending,setPending] = useState(false)
 const [batch,setBatch] = useState('')
 const [error,setError] = useState('')
 const [status,setStatus] = useState('')
 const [repair,setRepair] = useState<PreparationEditor>()
 const {user}=useAuth()
 async function returnToDispatch() {
  try { setCatalog(await preparationService.catalog(lab)) }
  catch (reason) { change({ ...selection }); setError(errorText(reason)); setRepair(undefined); return }
  change({ ...selection })
  setRepair(undefined)
 }
 const groups = plannedBottles(route)
 const assignments = new Map(selection.assignments.map(row => [bottleAssignmentKey(row),row]))
 useEffect(() => {
  let active = true
  preparationService.catalog(lab).then(data => { if (active) setCatalog(data) })
   .catch(reason => { if (active) setError(errorText(reason)) })
  return () => { active = false }
 },[lab])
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
  if (!Object.keys(items).length && !selection.deviceIds.length && !selection.assignments.length) {
   setError('Informe os itens entregues, os aparelhos ou os lotes utilizados.')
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
 return <Modal title="Registrar saída" onClose={repair?()=>void returnToDispatch():onClose}>
  {repair&&<PreparationCatalog lab={lab} canConfigure={user?.role==='ADMIN'} inline initialEditor={repair} onClose={()=>void returnToDispatch()}/>}
  <div hidden={Boolean(repair)}>
  <form className="collection-form" onSubmit={dispatch}>
   <fieldset disabled={pending || !catalog} className="collection-form">
    <legend>Itens entregues em campo</legend>
    <div className="collection-fields">
     {Object.entries(dispatchLabels).map(([key,label]) => <label key={key} className="field">
      {key === 'reagents' ? 'Reagentes entregues para uso em campo' : key === 'devices' ? 'Outros aparelhos ou observações' : label}
      <input name={key} maxLength={200}/>
     </label>)}
    </div>
    <fieldset>
     <legend>Aparelhos cadastrados</legend>
     {!catalog?.devices.length && <p>Nenhum aparelho cadastrado.</p>}
     <button type="button" className="button small" onClick={()=>setRepair({kind:'device'})}>Cadastrar aparelho</button>
     {catalog?.devices.map(device => <label className="preparation-choice" key={device.id}>
      <input type="checkbox" checked={selection.deviceIds.includes(device.id)} onChange={event => change({
       ...selection, deviceIds:event.target.checked ? [...selection.deviceIds,device.id] : selection.deviceIds.filter(id => id !== device.id),
      })}/> {device.code} · {device.name} · {device.type}{!device.active && ' · Inativo'}
     </label>)}
    </fieldset>
    <fieldset>
     <legend>Lotes dos frascos planejados</legend>
     <button type="button" className="button small" onClick={()=>setRepair({kind:'lot'})}>Preparar lote</button>
     <div className="collection-actions">
      <label className="field">Lote para aplicar em grupo<select value={batch} onChange={event => setBatch(event.target.value)}>
       <option value="">Sem lote</option>{lotOptions}
      </select></label>
      <button type="button" className="button small" onClick={() => assign(groups.flatMap(group => group.bottles),batch)}>Aplicar a toda a rota</button>
     </div>
     {groups.filter(group => group.bottles.length).map(({stop,bottles}) => <details className="preparation-record" key={stop.id}>
      <summary>{stop.location} · {bottles.filter(bottle => assignments.has(bottleAssignmentKey(bottle))).length}/{bottles.length} com lote</summary>
      <button type="button" className="button small" onClick={() => assign(bottles,batch)}>Aplicar lote ao ponto</button>
      {bottles.map(bottle => <label className="field" key={bottleAssignmentKey(bottle)}>
       Amostra {bottle.sample} · Frasco {formatBottleNumber(bottle.number)}
       <select value={assignments.get(bottleAssignmentKey(bottle))?.lotId ?? ''} onChange={event => assign([bottle],event.target.value)}>
        <option value="">Sem lote</option>{lotOptions}
       </select>
      </label>)}
     </details>)}
    </fieldset>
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
   {evaluation && <PreparationHistory snapshot={evaluation} route={route} lab={lab}/>}
   {error && <p className="error" role="alert">{error}</p>}
   {status && <p role="status">{status}</p>}
   <div className="collection-actions">
    <button type="button" className="button" disabled={pending || evaluating} onClick={() => change({ ...selection })}>Reavaliar condições</button>
    <button type="button" className="button" disabled={pending || evaluating || !evaluation} onClick={() => void savePreparation()}>Salvar preparação</button>
    <button className="button primary" disabled={pending || evaluating || !evaluation || blocked || !catalog}>Confirmar saída</button>
   </div>
  </form>
  </div>
 </Modal>
}
