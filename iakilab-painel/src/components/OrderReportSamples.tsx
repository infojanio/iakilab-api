import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Modal } from './common'
import { orderSampleKind, orderSampleRestriction, type OrderReportKind } from '../services/order-report-draft'
import type { ServiceOrderDetail } from '../services/service-orders'

export function OrderReportSamples({order,base,initialSampleId,onClose,matrix,useCalculations=false}:{order:ServiceOrderDetail;base:string;initialSampleId?:string;matrix?:OrderReportKind;useCalculations?:boolean;onClose:()=>void}) {
 const navigate=useNavigate()
 const samples=order.samples.filter(sample=>!useCalculations||sample.approvedCalculation)
 const initial=samples.find(row=>row.id===initialSampleId)
 const linked=new Map(order.reports.flatMap(report=>(report.sampleIds??[]).map(id=>[id,report] as const)))
 const [kind,setKind]=useState<OrderReportKind | undefined>(()=>matrix??(initial?orderSampleKind(initial.type):undefined))
 const [selected,setSelected]=useState<string[]>(()=>initial&&!linked.has(initial.id)&&!orderSampleRestriction(initial)?[initial.id]:[])
 const visibleSamples=kind?samples.filter(sample=>orderSampleKind(sample.type)===kind):[]
 const canStart=selected.length>0&&selected.length<=100
 return <Modal title="Criar laudo a partir da OS" onClose={onClose}>
  <p>{useCalculations?'Selecione as amostras com ficha aprovada que devem compor o laudo.':matrix?'Selecione as amostras que devem compor o laudo.':'Escolha a matriz do laudo para ver as amostras disponíveis.'}</p>
  {matrix?<p><strong>{matrix==='SOIL'?'Solo':'Água e efluentes'}</strong></p>:<label className="field">Matriz do laudo
   <select value={kind??''} onChange={event=>{setKind((event.target.value||undefined) as OrderReportKind|undefined);setSelected([])}}>
    <option value="">Selecione</option><option value="WATER">Água e efluentes</option><option value="SOIL">Solo</option>
   </select>
  </label>}
  {kind==='WATER'&&<p>O modelo de água usa uma amostra por documento. Cada amostra selecionada abrirá um formulário próprio.</p>}
  <ul className="order-link-samples">
   {visibleSamples.map(sample=>{
    const report=linked.get(sample.id)
    const restriction=report?'Já vinculada ao laudo '+report.identification:orderSampleRestriction(sample)
    return <li key={sample.id}><label>
     <input type="checkbox" disabled={!kind||!!restriction} checked={selected.includes(sample.id)}
      onChange={event=>setSelected(event.target.checked?[...selected,sample.id]:selected.filter(id=>id!==sample.id))}/>
     <span><strong>{sample.identification}</strong> · {sample.type}
      <span>Identificação original: {sample.externalIdentification||'Não informada'} · Origem: {sample.collectionOrigin?.location||sample.origin||'Não informada'}</span>
      <span>{restriction||(useCalculations?'Ficha v'+sample.approvedCalculation?.version:sample.analysisResult?'Resultado registrado':'Bancada pendente')}</span>
     </span>
    </label></li>
   })}
  </ul>
  {kind&&!visibleSamples.length&&<p>Nenhuma amostra desta matriz disponível para seleção.</p>}
  {selected.length>100&&<p role="alert">Selecione até 100 amostras por vez.</p>}
  <div className="modal-actions">
   <button className="button" onClick={onClose}>Cancelar</button>
   <button className="button primary" disabled={!kind||!canStart} onClick={()=>{
    if(kind&&canStart)navigate(base+'/reports/new?'+new URLSearchParams({os:order.id,matriz:kind,amostras:selected.join(','),...(useCalculations&&{calculos:'1'})}))
   }}>Abrir formulário</button>
  </div>
 </Modal>
}
