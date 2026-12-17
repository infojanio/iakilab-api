import {basicKeys,compose,fieldText,outputs,type Method,type Parameter,type BenchField} from '../services/bench'
import './service-parameters.css'

const group=(f:BenchField)=>{
 if(f.expression==='VISUAL')return 'Avaliação visual e sensorial'
 if(f.inputs)return 'Indicadores calculados'
 if(f.group==='BACTERIOLOGICAL')return 'Microbiológicos'
 if(!f.key.startsWith('soil-'))return 'Físico-químicos'
 const n=Number(f.key.slice(5))
 return n>=29&&n<=35?'Elementos':n>=23&&n<=28?'Textura':'Química do solo'
}

export function ServiceParameters({method,parameters,onChange}:{
 method:Method;parameters:Parameter[];onChange:(value:Parameter[])=>void
}){
 const fields=outputs(method)
 if(!fields.length)return <p>A ficha usa todas as leituras do cálculo aprovado.</p>
 const groups=Array.from(new Set(fields.map(group)))
 function include(keys:string[],checked:boolean){
  const selected=fields.filter(f=>keys.includes(f.key)?checked:parameters.some(p=>p.key===f.key))
  onChange(compose(selected,parameters))
 }
 function update(key:string,changes:Partial<Parameter>){
  onChange(parameters.map(p=>p.key===key?{...p,...changes}:p))
 }
 const basic=fields.filter(f=>basicKeys.includes(f.key))
 const required=parameters.filter(p=>p.required).length
 return <section className="service-parameters">
  <strong aria-live="polite">{parameters.length} parâmetros selecionados · {required} obrigatórios</strong>
  <p>Disponíveis na versão {method.version} · {fields.length}. Marque os itens do serviço. Os opcionais podem ser contratados por amostra na OS.</p>
  <div className="order-row-actions">
   {basic.length===basicKeys.length&&<button type="button" className="button small" onClick={()=>onChange(compose(basic,parameters,true).map(p=>({...p,required:p.key!=='freeChlorine'})))}>Físico-químicos básicos</button>}
   <button className="button small" type="button" onClick={()=>onChange(compose(fields,parameters))}>Selecionar todos</button>
   <button className="button small" type="button" onClick={()=>onChange([])}>Limpar seleção</button>
  </div>
  {!parameters.length&&<p role="alert">Selecione pelo menos um parâmetro para este ensaio.</p>}
  {groups.map(name=>{
   const members=fields.filter(f=>group(f)===name)
   const keys=members.map(f=>f.key)
   const count=parameters.filter(p=>keys.includes(p.key)).length
   return <details key={name} open={groups.length===1||undefined}>
    <summary>{name} · {count} de {keys.length}</summary>
    <label><input type="checkbox" checked={count===keys.length} onChange={e=>include(keys,e.target.checked)}/> Incluir grupo</label>
    {members.map(f=>{
     const p=parameters.find(row=>row.key===f.key)
     return <div className="service-param" key={f.key}>
      <label><input type="checkbox" checked={!!p} onChange={e=>include([f.key],e.target.checked)}/> {fieldText(f)}</label>
      {p&&<>
       <label><input type="checkbox" checked={p.required} onChange={e=>update(f.key,{required:e.target.checked})}/> Obrigatório</label>
       {['soil-2','soil-3','soil-9','soil-35','soil-6','soil-5'].includes(f.key)&&<label>
        <input type="checkbox" checked={!!p.auxiliary} onChange={e=>update(f.key,{auxiliary:e.target.checked,reference:'',criterion:undefined})}/> Apenas entrada de cálculo</label>}
       {!p.auxiliary&&<label className="field">Referência / VMP de {f.label}
        <input maxLength={160} value={p.reference} onChange={e=>update(f.key,{reference:e.target.value,criterion:undefined})}/>
       </label>}
       {f.inputs&&<small>Entradas necessárias · {f.inputs.map(v=>method.fields.find(input=>input.key===v.key)?.label).join(', ')}</small>}
      </>}
     </div>
    })}
   </details>
  })}
 </section>
}
