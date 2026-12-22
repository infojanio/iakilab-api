import { useState, type FormEvent } from 'react'
import { formatBottleNumber, type Route } from '../services/collection-routes'
import { ordersService, type OrderReceptionInput, type ServiceOrderDetail } from '../services/service-orders'
import type { InspectionDecision } from '../types/report'
import { inspectionLabels } from './SampleInspection'
import { Modal } from './common'

export function OrderReception({order,routes,lab,sampleId,onClose,onSave}:{
 order:ServiceOrderDetail; routes:Route[]; lab?:string; sampleId?:string; onClose:()=>void; onSave:(order:ServiceOrderDetail)=>void
}) {
 const [decisions,setDecisions]=useState<Record<string,InspectionDecision>>({})
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const activeSamples=[...new Map(order.samples.filter(sample=>sample.active!==false).map(sample=>[sample.id,sample])).values()]
 const activeSampleIds=new Set(activeSamples.map(sample=>sample.id))
 const samples=activeSamples.filter(sample=>order.pending.reception.includes(sample.id)&&(!sampleId||sample.id===sampleId))
 const received=activeSamples.filter(sample=>sample.receivedAt||sample.inspectionDecision).length
 const collected=routes.flatMap(route=>route.stops.flatMap(stop=>stop.plannedBottles
  .filter(bottle=>bottle.collected&&activeSampleIds.has(bottle.sample.id)).map(bottle=>({route,bottle}))))
 const boxes=routes.filter(route=>!route.boxReceipt&&collected.some(row=>row.route.id===route.id&&(!sampleId||row.bottle.sample.id===sampleId)))
 const read=(form:FormData,key:string)=>String(form.get(key)??'').trim()
 async function submit(event:FormEvent<HTMLFormElement>) {
  event.preventDefault()
  if(busy)return
  const form=new FormData(event.currentTarget)
  const condition=read(form,'condition')
  const storage=read(form,'storage')
  const temperature=read(form,'temperature')||undefined
  const input:OrderReceptionInput={
   boxes:boxes.map(({id})=>({routeId:id,receipt:{
    arrivedAt:new Date(read(form,'arrivedAt.'+id)||read(form,'arrivedAt')).toISOString(),
    condition:read(form,'boxCondition.'+id)||condition,storage:read(form,'storage.'+id)||storage,
    temperature:read(form,'temperature.'+id)||temperature,
   }})),
   samples:samples.map(sample=>{
    const visits=collected.filter(row=>row.bottle.sample.id===sample.id)
    const routeId=read(form,'box.'+sample.id)||visits[0]?.route.id
    const discrepancy=read(form,'reason.'+sample.id)||undefined
    return {sampleId:sample.id,inspection:{
     decision:decisions[sample.id]??'ACCEPTED',condition:read(form,'condition.'+sample.id)||condition,
     reason:discrepancy,arrival:routeId?{
      routeId,discrepancy,temperature:read(form,'sampleTemperature.'+sample.id)||undefined,
      storage:read(form,'sampleStorage.'+sample.id)||undefined,receivedBottles:[...new Set(visits.filter(row=>row.route.id===routeId&&
       form.has('bottle.'+sample.id+'.'+routeId+'.'+row.bottle.number)).map(row=>row.bottle.number))],
     }:undefined,
    }}
   }),
   close:(event.nativeEvent as SubmitEvent).submitter?.getAttribute('value')!=='save',
  }
  const missingReason=input.samples.find(row=>row.inspection.decision!=='ACCEPTED'&&!row.inspection.reason)
  if(missingReason){
   setError('Informe o motivo para '+samples.find(sample=>sample.id===missingReason.sampleId)?.identification+'.')
   return
  }
  setBusy(true);setError('')
  try { onSave(await ordersService.receive(order.id,input,lab)); onClose() }
  catch(error) { setError(error instanceof Error?error.message:'Não foi possível registrar o recebimento.') }
  finally { setBusy(false) }
 }
 return <Modal title={'Recebimento da OS '+order.number} onClose={()=>{if(!busy)onClose()}}>
  <form className="collection-form" onSubmit={submit}>
   <dl className="setup-metrics">
    <div><dt>Esperadas</dt><dd>{activeSamples.length} amostras</dd></div>
    <div><dt>Recebidas</dt><dd>{received} amostras</dd></div>
    <div><dt>Pendentes de recebimento</dt><dd>{activeSamples.length-received} amostras</dd></div>
   </dl>
   {!routes.length&&<p>Contagem baseada nas amostras cadastradas nesta OS. Previsão por rota indisponível.</p>}
   <fieldset className="collection-form" disabled={busy}>
    {!!(boxes.length||samples.length)&&<fieldset>
     <legend>Dados comuns da chegada</legend>
     {!!boxes.length&&<p>{boxes.length} caixa(s) a receber. Estes dados serão registrados para todas as caixas abaixo.</p>}
     <div className="collection-fields">
      {!!boxes.length&&<label className="field">Data e hora da chegada<input type="datetime-local" name="arrivedAt" required/></label>}
      <label className="field">Condição geral<input name="condition" required maxLength={500} placeholder="Ex.: íntegra e refrigerada"/></label>
      {!!boxes.length&&<>
       <label className="field">Temperatura das caixas (°C)<input name="temperature" inputMode="decimal" pattern="[+-]?[0-9]{1,9}([.,][0-9]{1,8})?"/></label>
       <label className="field">Local de armazenamento<input name="storage" required maxLength={500}/></label>
      </>}
     </div>
     {boxes.map(route=><details className="preparation-record" key={route.id}>
      <summary>{route.name||'Rota de coleta'} · Caixa {route.dispatchItems?.cooler||'do despacho'}</summary>
      <p>Preencha apenas os dados que diferirem da chegada informada acima.</p>
      <div className="collection-fields">
       <label className="field">Data e hora<input type="datetime-local" name={'arrivedAt.'+route.id}/></label>
       <label className="field">Temperatura (°C)<input name={'temperature.'+route.id} inputMode="decimal" pattern="[+-]?[0-9]{1,9}([.,][0-9]{1,8})?"/></label>
       <label className="field">Condição<input name={'boxCondition.'+route.id} maxLength={500}/></label>
       <label className="field">Armazenamento<input name={'storage.'+route.id} maxLength={500}/></label>
      </div>
     </details>)}
    </fieldset>}
    {samples.length>0&&<section>
     <h3>Amostras a conferir ({samples.length})</h3>
     <p>Os frascos coletados já estão selecionados. Abra apenas as amostras com divergência.</p>
     {samples.map(sample=>{
      const byRoute=[...new Map(collected.filter(row=>row.bottle.sample.id===sample.id)
       .map(row=>[row.route.id,row.route])).values()]
      return <details className="preparation-record" key={sample.id} open={sampleId===sample.id||undefined}>
       <summary>{sample.identification} · {sample.collectionOrigin?.location||sample.collectionPoint||sample.type} · {decisions[sample.id]?inspectionLabels[decisions[sample.id]]:'Aguardando inspeção'}</summary>
       {sample.collectedAt&&<p>Coleta registrada em {new Date(sample.collectedAt).toLocaleString('pt-BR')}.</p>}
       {byRoute.length>1&&<label className="field">Caixa de referência<select name={'box.'+sample.id}>
        {byRoute.map(route=><option key={route.id} value={route.id}>{route.name||'Rota de coleta'}</option>)}
       </select></label>}
       {byRoute.map(route=><fieldset key={route.id}><legend>Frascos · {route.name||'Rota de coleta'}</legend>
        {[...new Set(collected.filter(row=>row.route.id===route.id&&row.bottle.sample.id===sample.id).map(row=>row.bottle.number))].map(number=>
         <label className="preparation-choice" key={number}><input type="checkbox" defaultChecked
          name={'bottle.'+sample.id+'.'+route.id+'.'+number}/> {formatBottleNumber(number)}</label>)}
       </fieldset>)}
       {!!byRoute.length&&<div className="collection-fields">
        <label className="field">Temperatura da amostra (°C)<input inputMode="decimal" name={'sampleTemperature.'+sample.id}
         pattern="[+-]?[0-9]{1,9}([.,][0-9]{1,8})?"/></label>
        <label className="field">Armazenamento específico<input name={'sampleStorage.'+sample.id} maxLength={500}/></label>
       </div>}
       <label className="field">Condição específica<input name={'condition.'+sample.id} maxLength={500}/></label>
       <label className="field">Decisão<select value={decisions[sample.id]??'ACCEPTED'} onChange={event=>setDecisions(current=>
        ({...current,[sample.id]:event.target.value as InspectionDecision}))}>
        {Object.entries(inspectionLabels).map(([value,label])=><option value={value} key={value}>{label}</option>)}
       </select></label>
       <label className="field">Motivo ou divergência<input name={'reason.'+sample.id} maxLength={500}/></label>
      </details>
     })}
    </section>}
    {!boxes.length&&!samples.length&&<p>{order.samples.some(sample=>sample.inspectionDecision)?
     'O recebimento já está registrado. Confirme o encerramento da OS.':'Não há amostras para receber. Confirme o encerramento da OS.'}</p>}
   </fieldset>
   {error&&<p role="alert" className="error">{error}</p>}
   <div className="modal-actions">
    <button type="button" className="button" onClick={onClose} disabled={busy}>Cancelar</button>
    {!sampleId&&<button className="button primary" type="submit" value="close" disabled={busy}>{busy?'Salvando…':boxes.length||samples.length?'Receber e encerrar OS':'Encerrar OS'}</button>}
    {!!(boxes.length||samples.length)&&<button className={sampleId?"button primary":"button"} type="submit" value="save" disabled={busy}>Salvar recebimento</button>}
   </div>
  </form>
 </Modal>
}
