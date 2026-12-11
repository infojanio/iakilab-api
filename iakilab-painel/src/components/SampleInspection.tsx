import { equipmentService, metrologicalLabels, type Equipment } from '../services/equipment'
import { Link } from 'react-router-dom'
import { formatBottleNumber } from '../services/collection-routes'
import { FieldCorrections } from './FieldCorrections'
import { fieldDateTime } from '../services/field-operations'
import { useEffect, useState, type FormEvent } from 'react'
import { Panel, usePaths } from './common'
import { useAuth } from '../context/AuthContext'
import { samplesService, type BottleLabel } from '../services/resources'
import type { InspectionDecision, SampleDTO } from '../types/report'

export const inspectionLabels: Record<InspectionDecision,string> = {
 ACCEPTED: 'Aceita',
 ACCEPTED_WITH_RESERVATION: 'Aceita com ressalva',
 REJECTED: 'Rejeitada',
}

export function SampleInspection({ sample, laboratoryId, routeId, originOrder, locatedBottle, bottleError, onChange }: {
 sample: SampleDTO; laboratoryId?: string; routeId?:string; originOrder?:string; locatedBottle?:BottleLabel; bottleError?:string; onChange: (updated: SampleDTO) => void
}) {
 const {base}=usePaths()
 const {user}=useAuth()
 const [correction,setCorrection]=useState<string>()
 const [decision,setDecision]=useState<InspectionDecision|''>('')
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')

 const [equipment,setEquipment] = useState<Equipment[]>([])
 const [equipmentError,setEquipmentError] = useState('')
 useEffect(()=>{
  if (!sample.analysisStartedAt || sample.analysisResult) return
  let active = true
  equipmentService(laboratoryId).read().then(data=>{
   if(active)setEquipment(data.devices.filter(row=>!row.state.blocking && row.profile?.usage!=='FIELD'))
  }).catch(error=>{if(active)setEquipmentError(error.message)})
  return ()=>{active=false}
 },[sample.analysisStartedAt,sample.analysisResult,laboratoryId])
 const visits=sample.fieldVisits??[]
 const boxes=visits.filter(visit=>visit.route.boxReceipt)
 const [selectedRoute,setSelectedRoute]=useState(()=>boxes.find(visit=>visit.route.id===routeId)?.route.id||boxes[0]?.route.id||'')
 const locatedRoute=boxes.find(visit=>visit.route.id===locatedBottle?.routeId)?.route.id
 useEffect(()=>{if(locatedRoute)setSelectedRoute(locatedRoute)},[locatedRoute])
 const box=boxes.find(visit=>visit.route.id===selectedRoute)
 const requiresBox=visits.some(visit=>visit.fieldRecord)
 const read=(data:FormData,key:string)=>String(data.get(key)??'').trim()
 async function save(operation: () => Promise<SampleDTO>) {
  if(busy)return
  setBusy(true)
  setError('')
  try{onChange(await operation())}
  catch(error){setError(error instanceof Error ? error.message : 'Não foi possível concluir a operação.')}
  finally{setBusy(false)}
 }

 function receive(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  const data=new FormData(event.currentTarget)
  const condition=String(data.get('condition')||'').trim()
  const reason=String(data.get('reason')||'').trim()
  if(!decision||!condition||(decision!=='ACCEPTED'&&!reason)){
   setError('Informe a condição, selecione a decisão e preencha o motivo quando exigido.')
   return
  }
  if(requiresBox&&!box){setError('Registre primeiro a chegada da caixa na rota.');return}
  const arrival=box?{routeId:box.route.id,temperature:read(data,'temperature')||undefined,
   storage:read(data,'storage')||undefined,discrepancy:read(data,'discrepancy')||undefined,
   receivedBottles:data.getAll('bottles').map(Number)}:undefined
  void save(()=>samplesService.inspect(sample.id,laboratoryId,{decision,condition,reason,arrival}))
 }

 function finish(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  const form=new FormData(event.currentTarget)
  const result=read(form,'result')
  const selections=form.getAll('equipment').map(id=>({deviceId:String(id),parameter:read(form,'parameter.'+id)||undefined}))
  void save(()=>samplesService.saveAnalysis(sample.id,laboratoryId,result,selections.length?selections:undefined))
 }

 return <>
  {error&&<p className="error" role="alert">{error}</p>}
  <div id="inspecao" tabIndex={-1}>
   {bottleError&&<p role="alert" className="error">{bottleError}</p>}
   {locatedBottle&&<Panel title="Frasco localizado"><p>
    <strong>{locatedBottle.code} · Frasco {formatBottleNumber(locatedBottle.bottleNumber)}</strong>
    {locatedBottle.purpose&&' · '+locatedBottle.purpose}
   </p></Panel>}
  <Panel title="Inspeção no recebimento">
   {sample.inspectionDecision ? <dl>
    <dt>Decisão</dt><dd>{inspectionLabels[sample.inspectionDecision]}</dd>
    <dt>Recebida em</dt><dd>{sample.receivedAt ? new Date(sample.receivedAt).toLocaleString('pt-BR') : '—'}</dd>
    <dt>Responsável</dt><dd>{sample.receivedByName}</dd>
    <dt>Condição de chegada</dt><dd>{sample.arrivalCondition}</dd>
    {sample.inspectionReason&&<><dt>Motivo</dt><dd>{sample.inspectionReason}</dd></>}
    {sample.receptionData&&<>
     <dt>Frascos recebidos</dt><dd>{sample.receptionData.receivedBottles.map(number=>formatBottleNumber(number)).join(', ')||'Nenhum'}</dd>
     {sample.receptionData.temperature!==undefined&&<><dt>Temperatura da amostra na chegada</dt><dd>{sample.receptionData.temperature} °C</dd></>}
     {sample.receptionData.storage&&<><dt>Armazenamento da amostra</dt><dd>{sample.receptionData.storage}</dd></>}
     {sample.receptionData.discrepancy&&<><dt>Divergência na chegada</dt><dd>{sample.receptionData.discrepancy}</dd></>}
    </>}
    {sample.inspectionDecision==='REJECTED'&&<><dt>Recoleta</dt><dd>{sample.recollectionResolvedAt?'Resolvida':'Pendente'}</dd></>}
   </dl> : <>
    <p>Confira a amostra que chegou ao laboratório, registre a condição e selecione a decisão de recebimento.</p>
    {requiresBox&&!box ? <div>
     <p>Registre a chegada da caixa para liberar a inspeção.</p>
     {visits.filter(visit=>visit.fieldRecord).map((visit,index)=><p key={visit.route.id}>
      <Link className={index===0?'button primary':'button'}
       to={base+'/collection-routes/'+visit.route.id+(originOrder?'?'+new URLSearchParams({os:originOrder}):'')}
       state={{inspectionSample:sample.id}}>Receber caixa · {visit.route.name||visit.location}</Link>
     </p>)}
    </div> : <form onSubmit={receive} className="report-form">
     <fieldset disabled={busy} className="form-grid">
      {boxes.length>0&&<label className="field">Caixa do despacho<select value={selectedRoute} onChange={event=>setSelectedRoute(event.target.value)}>
       {boxes.map(visit=><option key={visit.route.id} value={visit.route.id}>{visit.route.name||visit.location} · {fieldDateTime(visit.route.boxReceipt!.arrivedAt)}</option>)}
      </select></label>}

      {box&&<div key={box.route.id}>
       <p>Frascos coletados na caixa</p>
       {box.bottles.map(number=><label className="field" key={number}>
        <span><input type="checkbox" name="bottles" value={number} defaultChecked/> {formatBottleNumber(number)}</span>
       </label>)}
       <label className="field">Temperatura específica da amostra na chegada (°C)<input name="temperature" inputMode="decimal"/></label>
       <label className="field">Armazenamento da amostra (se diferente da caixa)<input name="storage" maxLength={500}/></label>
       <label className="field">Falta, divergência ou condição dos frascos<textarea name="discrepancy" maxLength={500}/></label>
      </div>}
      <label className="field">Condição de chegada<textarea name="condition" required maxLength={2000}/></label>
      <label className="field">Decisão<select required value={decision} onChange={event=>setDecision(event.target.value as InspectionDecision|'')}>
       <option value="">Selecione uma decisão</option>
       {Object.entries(inspectionLabels).map(([value,label])=><option value={value} key={value}>{label}</option>)}
      </select></label>
      {decision&&<label className="field">Motivo{decision==='ACCEPTED' ? ' (opcional)' : ''}<textarea name="reason" required={decision!=='ACCEPTED'} maxLength={2000}/></label>}
     </fieldset>
     <button className="button primary" disabled={busy||(requiresBox&&!box)}>Confirmar recebimento</button>
    </form>}
   </>}
  {sample.inspectionDecision&&<FieldCorrections kind="INSPECTION" id={sample.id} lab={laboratoryId}/>}
  </Panel>
  </div>
  {sample.inspectionDecision && sample.inspectionDecision!=='REJECTED'&&<div id="analise" tabIndex={-1}><Panel title="Análise">
   {sample.inspectionReason&&<p>Observação da inspeção: {sample.inspectionReason}</p>}
   {sample.analysisResult ? <>
    <p style={{whiteSpace:'pre-wrap'}}>{sample.analysisResult}</p>
    {!!sample.analysisEquipment?.length&&<ul>{sample.analysisEquipment.map((trace,index)=><li key={index}>
     <Link to={base+'/equipment/'+trace.id}>{trace.code} · {trace.name}</Link>
     {' · '}{trace.parameter ?? 'Bancada'} · {metrologicalLabels[trace.state.metrological as keyof typeof metrologicalLabels]}
     {' · '}{trace.analyst?.name} · {new Date(trace.at).toLocaleString('pt-BR')}
    </li>)}</ul>}
    {user?.role==='ADMIN'&&(correction===undefined
     ? <button className="button" disabled={busy} onClick={()=>setCorrection(sample.analysisResult!)}>Corrigir resultado de bancada</button>
     : <form className="report-form" onSubmit={event=>{
      event.preventDefault()
      const form=new FormData(event.currentTarget)
      const result=read(form,'result')
      const reason=read(form,'reason')
      if(result&&reason)void save(async()=>{
       const updated=await samplesService.correctAnalysis(sample.id,laboratoryId,{result,reason,previous:correction})
       setCorrection(undefined)
       return updated
      })
     }}>
      <fieldset disabled={busy}>
       <label className="field">Resultado corrigido<textarea name="result" defaultValue={correction} required maxLength={10000}/></label>
       <label className="field">Motivo da correção<textarea name="reason" required maxLength={2000}/></label>
       <div className="modal-actions">
        <button type="button" className="button" onClick={()=>setCorrection(undefined)}>Cancelar</button>
        <button className="button primary" type="submit">Salvar correção</button>
       </div>
      </fieldset>
     </form>)}
   </> : sample.analysisStartedAt ?
    <form onSubmit={finish} className="report-form">
     <label className="field">Resultado<textarea name="result" required maxLength={10000} disabled={busy}/>
      <small>Para separar parâmetro, valor e unidade no laudo, use uma linha por ensaio no formato Parâmetro: valor | unidade.</small>
     </label>
     {equipmentError&&<p role="alert">Equipamentos · {equipmentError}</p>}
     {!!equipment.length&&<fieldset><legend>Equipamentos utilizados</legend>
      {equipment.map(row=><div key={row.id} className="collection-fields">
       <label><input type="checkbox" name="equipment" value={row.id}/> {row.code} · {row.name}</label>
       {!!row.parameters.length&&<label className="field">Parâmetro<select name={'parameter.'+row.id}>
        <option value="">Geral</option>{row.parameters.map(({parameter})=><option key={parameter}>{parameter}</option>)}
       </select></label>}
      </div>)}
     </fieldset>}
     <button className="button primary" disabled={busy}>Registrar resultado</button>
    </form> :
    <button className="button primary" disabled={busy} onClick={()=>void save(()=>samplesService.startAnalysis(sample.id,laboratoryId))}>Iniciar análise</button>}
  </Panel></div>}
 </>
}
