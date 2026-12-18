import {useState} from 'react'
import {Modal} from './common'
import {benchService} from '../services/bench'
import {composeReport,reportModels} from '../services/report-composition'
import type {ParameterDefinition} from '../types/report-draft'

export function ReportComposition({soil,lab,rows,samples,append}:{
  soil:boolean;lab?:string;rows:ParameterDefinition[];samples:{results:Record<string,string>}[];append:(lines:ParameterDefinition[],updates:Map<string,ParameterDefinition>)=>void
}){
  const [models,setModels]=useState(()=>reportModels(soil))
  const [index,select]=useState(0)
  const [open,show]=useState(false)
  const [busy,loading]=useState(false)
  const [warning,warn]=useState(false)
  async function load(){
    select(0);warn(false);loading(true)
    try{setModels(reportModels(soil,lab?await benchService(lab).get():undefined))}
    catch{setModels(reportModels(soil));warn(true)}
    finally{loading(false);show(true)}
  }
  const model=models[index]
  const filled=new Set(samples.flatMap(sample=>Object.keys(sample.results).filter(k=>sample.results[k]?.trim())))
  const {missing,updates}=composeReport(rows,model,filled)
  const excessive=rows.length+missing.length>300
  return <>
    <button type="button" disabled={busy} className="button" onClick={load}>{busy?'Carregando modelos…':'Completar lista de parâmetros'}</button>
    {open&&<Modal title="Parâmetros do relatório" onClose={()=>show(false)}>
      {warning&&<p role="alert">Não foi possível consultar o laboratório. Apenas o catálogo padrão está disponível.</p>}
      <label className="field">Modelo ou serviço<select value={index} onChange={e=>select(Number(e.target.value))}>
        {models.map((m,i)=><option key={i} value={i}>{m.name} · {m.lines.length} parâmetros</option>)}
      </select></label>
      <p>Os resultados existentes serão mantidos. Confira os campos adicionais antes de inserir. Esta ação não importa resultados nem aprova ensaios.</p>
      <p role="status">{model.lines.length-missing.length} linhas já presentes · {missing.length} a incluir</p>
      {updates.size>0&&<>
        <p>O modelo ajusta o nome ou a unidade destas linhas vazias do catálogo inicial.</p>
        <ul>{[...updates.values()].map(f=>{
          const old=rows.find(row=>row.id===f.id)!
          return <li key={f.id}>{old.parameter} ({old.unit||'sem unidade'}) → {f.parameter} ({f.unit||'sem unidade'})</li>
        })}</ul>
      </>}
      <ul>{missing.map(f=><li key={f.id}>{[f.parameter,f.unit,f.method,f.reference].filter(Boolean).join(' · ')}</li>)}</ul>
      {excessive&&<p role="alert">Esta composição ultrapassa o limite de 300 parâmetros.</p>}
      <div className="modal-actions"><button type="button" className="button" onClick={()=>show(false)}>Cancelar</button>
        <button type="button" disabled={(!missing.length&&!updates.size)||excessive} className="button primary" onClick={()=>{append(missing,updates);show(false)}}>{missing.length?'Adicionar linhas faltantes':'Aplicar ajustes'}</button>
      </div>
    </Modal>}
  </>
}
