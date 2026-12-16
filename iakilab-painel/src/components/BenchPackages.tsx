import {useState} from 'react'
import {Link} from 'react-router-dom'
import {eligibleVersions,packageItem,starters,type BenchPackage,type PackageDefinition,type PackageItem,type Method,type BenchSample} from '../services/bench'
import {Modal} from './common'

type Props={methods:Method[];packages:BenchPackage[];busy:boolean}
const describe=(m:Method)=>m.definition.name+' · v'+m.version+' · '+m.definition.reference
const pending='Pendente de configuração ou aprovação'

export function PackageCatalog({methods,packages,busy,matrix,send,canManage,error}:Props&{
 matrix:PackageDefinition['matrix'];send:(body:object)=>Promise<unknown>;canManage:boolean;error:string
}){
 const [editor,edit]=useState<{draft:PackageDefinition;previousId?:string}>()
 const draft=editor?.draft
 const update=(patch:Partial<PackageDefinition>)=>editor&&edit({...editor,draft:{...editor.draft,...patch}})
 function change(index:number,patch:Partial<PackageItem>){
  update({items:draft!.items.map((item,i)=>index===i?{...item,...patch}:item)})
 }
 const available=methods.filter(m=>m.stage!=='ARCHIVED')
 return <>
  <p>O pacote define o serviço e a Referência / VMP. Cada edição cria uma versão e mantém as fichas anteriores.</p>
  {packages.map(({id,definition:d,version})=><article className="bench-method-card" key={id}>
   <div><h3>{d.name} · v{version}</h3><p>{[d.origin,d.purpose,d.source,d.validFrom,d.validUntil].filter(Boolean).join(' · ')}</p>
   {d.items.map((item,i)=><p key={i}>{item.name} · {item.required?'Obrigatório':'Opcional'} · {eligibleVersions(item,methods).map(describe).join(' / ')||pending}</p>)}</div>
   {canManage&&<button className="button" disabled={busy} onClick={()=>edit({draft:d,previousId:id})}>Editar composição</button>}
  </article>)}
  <h3>Conjuntos de partida do IAkiLab</h3>
  {starters(matrix,methods).map(d=><article className="bench-method-card" key={d.name}>
   <div><strong>{d.name}</strong>{d.items.map(item=><p key={item.name}>{item.name} · {eligibleVersions(item,methods).map(describe).join(' / ')||pending}</p>)}</div>
   {canManage&&<button className="button" disabled={busy} onClick={()=>edit({draft:d})}>Configurar pacote</button>}
  </article>)}
  {draft&&<Modal title="Configurar pacote" onClose={()=>!busy&&edit(undefined)}>
   <form onSubmit={async e=>{
    e.preventDefault()
    if(await send({action:'publish-package',definition:draft,previousId:editor.previousId}))edit(undefined)
   }}>
    <div className="form-grid">{Object.entries({name:'Nome',origin:'Origem',purpose:'Finalidade',source:'Fonte da referência',validFrom:'Vigente desde',validUntil:'Vigente até'} as const).map(([k,label])=>
     <label className="field" key={k}>{label}<input type={k.startsWith('valid')?'date':'text'} maxLength={120} required={['name','purpose'].includes(k)}
      value={String(draft[k as keyof PackageDefinition]??'')} onChange={e=>update({[k]:e.target.value|| (k.startsWith('valid')?undefined:'')})}/></label>)}</div>
    {draft.items.map((item,i)=>{
     const method=eligibleVersions(item,methods)[0]??available.find(m=>m.familyId===item.familyId)
     return <fieldset key={i}><legend>Ensaio {i+1}</legend>
      <label className="field">Escopo<input required maxLength={120} value={item.name} onChange={e=>change(i,{name:e.target.value})}/></label>
      <label className="field">Método do laboratório<select value={item.familyId??''} onChange={e=>{
       const m=available.find(m=>m.familyId===e.target.value)
       change(i,packageItem(item.name||m?.definition.name||'',m,item.required))
      }}><option value="">Pendente de configuração</option>
       {available.filter((m,j)=>available.findIndex(v=>v.familyId===m.familyId)===j).map(m=>
        <option key={m.familyId} value={m.familyId}>{m.definition.name} · {m.definition.reference}</option>)}
      </select></label>
      <p>{eligibleVersions(item,methods).map(describe).join(' / ')||pending}</p>
      <label><input type="checkbox" checked={item.required} onChange={e=>change(i,{required:e.target.checked})}/> Ensaio obrigatório</label>
      {item.parameters.map((p,j)=>{
       const patch=(v:Partial<typeof p>)=>change(i,{parameters:item.parameters.map((old,k)=>j===k?{...old,...v}:old)})
       return <div className="form-grid" key={p.key}>
        <label><input type="checkbox" checked={p.required} onChange={e=>patch({required:e.target.checked})}/> {method?.fields.find(f=>f.key===p.key)?.label??p.key} ({p.unit}) obrigatório</label>
        <label className="field">Referência / VMP<input maxLength={160} value={p.reference} onChange={e=>patch({reference:e.target.value})}/></label>
       </div>
      })}
      <button type="button" className="button small" disabled={!i} onClick={()=>{
       const items=[...draft.items]
       items.splice(i-1,0,...items.splice(i,1))
       update({items})
      }}>Mover acima</button>
      <button type="button" className="button small" onClick={()=>update({items:draft.items.filter((_,j)=>i!==j)})}>Remover ensaio</button>
     </fieldset>
    })}
    <button type="button" className="button" disabled={draft.items.length>=24} onClick={()=>update({items:[...draft.items,packageItem('')]})}>Adicionar ensaio</button>
    {error&&<p role="alert">{error}</p>}
    <button className="button primary" disabled={busy||!draft.items.length}>Aprovar composição e referências</button>
   </form>
  </Modal>}
 </>
}

export function PackagePlanning({packages,methods,samples,busy,catalog,assign,initial}:Props&{
 samples:BenchSample[];catalog:string;initial?:string;assign:(body:object)=>Promise<void>
}){
 const [id,select]=useState('')
 const [sampleId,sample]=useState(initial??'')
 const pack=packages.find(p=>p.id===id)
 const target=samples.find(s=>s.id===sampleId)
 if(!packages.length)return <p>Nenhum pacote nesta matriz. <Link to={catalog}>Configurar no catálogo</Link></p>
 return <section className="bench-method-group">
  <h3>Planejar por pacote</h3>
  <div className="form-grid">
   <label className="field">Pacote de ensaios<select disabled={busy} value={id} onChange={e=>select(e.target.value)}>
    <option value="">Selecione o serviço</option>{packages.map(p=><option key={p.id} value={p.id}>{p.definition.name} · v{p.version}</option>)}
   </select></label>
   <label className="field">Amostra aceita<select disabled={busy} value={target?.id??''} onChange={e=>sample(e.target.value)}>
    <option value="">Selecione a amostra</option>{samples.map(s=><option key={s.id} value={s.id}>{s.identification}</option>)}
   </select></label>
  </div>
  {pack&&<ConfirmPackage key={pack.id+sampleId} {...{pack,methods,busy,target,catalog,assign}}/>}
 </section>
}

function ConfirmPackage({pack,methods,busy,target,catalog,assign}:{
 pack:BenchPackage;methods:Method[];busy:boolean;target?:BenchSample;catalog:string;assign:(body:object)=>Promise<void>
}){
 const d=pack.definition
 const [ids,setIds]=useState<Record<number,string>>({})
 const [options,setOptions]=useState<string[]>([])
 const items=d.items.map((item,i)=>{
  const versions=eligibleVersions(item,methods)
  const existing=target?.benchAssays.find(a=>a.packageId===pack.id&&versions.some(m=>m.id===a.methodId))
  const selected=Boolean(item.required||existing||options.includes(String(i)))
  const method=versions.find(m=>m.id===(existing?.methodId??ids[i]))??(versions.length===1?versions[0]:undefined)
  const parameterKeys=existing?.parameterKeys??item.parameters.filter(p=>p.required||options.includes(i+p.key)).map(p=>p.key)
  return {item,versions,selected,method,parameterKeys,existing}
 })
 const chosen=items.filter(row=>row.selected)
 function toggle(key:string){setOptions(options.includes(key)?options.filter(k=>k!==key):[...options,key])}
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date())
 const expired=Boolean(d.validFrom&&today<d.validFrom||d.validUntil&&today>d.validUntil)
 return <>
  <p>{[d.origin,d.purpose,d.source,d.validFrom,d.validUntil].filter(Boolean).join(' · ')}</p>
  {expired&&<p role="alert">Pacote fora da vigência.</p>}
  {items.map(({item,versions,selected,method,parameterKeys,existing},i)=><fieldset key={i} disabled={busy||!!existing}>
   <legend>{item.name} · {existing?'Já atribuído':item.required?'Obrigatório':'Opcional'}</legend>
   {!item.required&&<label><input type="checkbox" checked={selected} onChange={()=>toggle(String(i))}/> Incluir ensaio</label>}
   {!versions.length?<p>{pending} · <Link to={catalog}>Abrir catálogo</Link></p>:
    versions.length===1?<p>{describe(versions[0])}</p>:<label className="field">Versão aprovada<select value={method?.id??''} onChange={e=>setIds({...ids,[i]:e.target.value})}>
     <option value="">Escolha a versão</option>{versions.map(m=><option key={m.id} value={m.id}>{describe(m)}</option>)}
    </select></label>}
   {selected&&method&&item.parameters.map(p=><label className="order-row-actions" key={p.key}>
    <input type="checkbox" checked={parameterKeys.includes(p.key)} disabled={p.required} onChange={()=>toggle(i+p.key)}/>
    {[method.fields.find(f=>f.key===p.key)?.label,p.unit,p.reference].filter(Boolean).join(' · ')}
   </label>)}
  </fieldset>)}
  <button className="button primary" disabled={busy||expired||!target||!chosen.length||chosen.some(v=>!v.method||v.item.parameters.length&&!v.parameterKeys.length)}
   onClick={()=>void assign({sampleId:target?.id,packageId:pack.id,choices:chosen.map(v=>({methodId:v.method?.id,parameterKeys:v.parameterKeys}))})}>
   Confirmar versões e atribuir {chosen.length} ensaio(s){target?' a '+target.identification:''}
  </button>
 </>
}
