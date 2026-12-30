import {serviceStatus,sheetChanges} from '../services/analysis-setup'
import {ServiceParameters} from './ServiceParameters'
import {useState} from 'react'
import {Link} from 'react-router-dom'
import {benchService,benchMatrixLabels,compatibleField,compose,inputsFor,outputs,overlapLabels,eligibleVersions,packageItem,starters,type BenchPackage,type PackageDefinition,type PackageItem,type Method,type BenchSample} from '../services/bench'
import {Modal} from './common'

type Props={methods:Method[];packages:BenchPackage[];busy:boolean}
const describe=(m:Method)=>m.definition.name+' · v'+m.version+' · '+m.definition.reference
const pending='Pendente de configuração ou aprovação'

export function PackageCatalog({lab,revise,methods,packages,busy,matrix,send,canManage,error}:Props&{
 lab?:string;revise:(pack:BenchPackage)=>void;matrix:PackageDefinition['matrix'];send:(body:object)=>Promise<unknown>;canManage:boolean;error:string
}){
 const [search,find]=useState('')
 const [filter,filterBy]=useState('')
 const [history,setHistory]=useState<BenchPackage[]>([])
 const [failure,fail]=useState(false)
 const visible=packages.filter(p=>(!filter||serviceStatus(p,methods,new Date().toLocaleDateString('sv-SE')).status===filter)&&[p.definition.name,p.definition.source,p.definition.origin,p.definition.purpose,...p.definition.items.map(i=>i.name)].join(' ').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
 const [editor,edit]=useState<{draft:PackageDefinition;previousId?:string}>()
 const draft=editor?.draft
 const update=(patch:Partial<PackageDefinition>)=>editor&&edit({...editor,draft:{...editor.draft,...patch}})
 function change(index:number,patch:Partial<PackageItem>){
  update({items:draft!.items.map((item,i)=>index===i?{...item,...patch}:item)})
 }
 const available=methods.filter(m=>m.stage==='APPROVED')
 const source=(item:PackageItem)=>{
  if(item.methodId)return available.find(m=>m.id===item.methodId)
  const options=eligibleVersions(item,methods)
  return options.length===1?options[0]:undefined
 }
 const overlaps=overlapLabels(draft?.items.map(item=>({method:source(item),parameterKeys:item.parameters.map(p=>p.key)}))??[])
 const incomplete=(draft?.items??[]).flatMap(item=>{
  const m=source(item)
  if(!m)return item.required?[item.name]:[]
  if(!m.definition.reportPanel)return []
  return outputs(m).filter(f=>(!item.parameters.length||item.parameters.some(p=>p.key===f.key))&&!f.method?.trim()).map(f=>f.label)
 })
 return <>
  <h2>Fichas publicadas ({packages.length})</h2>
  {!packages.length&&<p>Ainda não há fichas publicadas nesta matriz.</p>}
  <div className="sheet-search">
  {!!packages.length&&<label className="field">Buscar nas fichas publicadas<input type="search" placeholder="Nome, método, finalidade ou referência" value={search} onChange={e=>find(e.target.value)}/></label>}
  {!!packages.length&&<label className="field">Situação<select value={filter} onChange={e=>filterBy(e.target.value)}>
    <option value="">Todas</option>{['Configurado','Revisar métodos','Revisar referências','Fora da vigência'].map(v=><option key={v}>{v}</option>)}
  </select></label>}
  </div>
  {failure&&<p role="alert">Não foi possível consultar as versões. Reabra o histórico.</p>}
  {!!packages.length&&!visible.length&&<p>Nenhuma ficha encontrada.</p>}
  {visible.map(pack=>{
    const {id,definition:d,version}=pack
    const status=serviceStatus(pack,methods,new Date().toLocaleDateString('sv-SE'))
    return <article className="bench-method-card setup-service" key={id}>
   <div><h3>{d.name} · v{version}</h3><small>{benchMatrixLabels[d.matrix]}</small><p>{[d.origin,d.purpose,d.source,d.validFrom,d.validUntil].filter(Boolean).join(' · ')}</p>
   <div className="setup-tools"><strong className={status.status==='Configurado'?'setup-ready':'setup-warning'}>{status.status}</strong>
   <span>{status.total} parâmetros</span><span>{d.items.length-status.missing.length} de {d.items.length} ensaios vinculados</span>
   <span>{status.pending} critérios pendentes</span></div>
   {!!status.missing.length&&<p>Confira as versões de {status.missing.join(', ')} na etapa Métodos.</p>}
   <details><summary>Ver composição</summary>
   {d.items.map((item,i)=><div key={i}><p>{item.name} · {item.required?'Obrigatório':'Opcional'} · {eligibleVersions(item,methods).map(describe).join(' / ')||pending}</p>
   {item.parameters.map(p=><p key={p.key}>{p.reportGroup&&p.reportGroup+" · "}{methods.find(m=>m.id===item.methodId)?.fields.find(f=>f.key===p.key)?.label??p.key} · {p.unit} · {p.analyticalMethod||'Sem método analítico explícito'} · {p.required?'Obrigatório':'Opcional'} · {p.reference||'Referência pendente'}{p.noCriterionReason&&' · '+p.noCriterionReason}</p>)}
   </div>)}</details>
   <details onToggle={async e=>{
    if(!e.currentTarget.open||!lab)return
    try{setHistory((await benchService(lab).versions()).packages);fail(false)}catch{fail(true)}
   }}><summary>Histórico de publicação</summary>
    {history.filter(p=>p.familyId&&p.familyId===pack.familyId).map(p=>{
      const changes=sheetChanges(p,pack)
      return <div key={p.id}>
       <p>v{p.version} · {p.definition.name} · {p.approvedAt&&new Date(p.approvedAt).toLocaleString('pt-BR')} · {p.definition.source}</p>
       {p.version<pack.version&&<details><summary>Comparar v{p.version} com v{pack.version}</summary>
        {changes.length?<ul>{changes.map(line=><li key={line}>{line}</li>)}</ul>:<p>Sem diferenças nos campos comparados.</p>}
       </details>}
      </div>
    })}
   </details></div>
   {canManage&&<button className="button" disabled={busy} onClick={()=>{
     const copy={...d,name:(d.name.slice(0,110)+' (cópia)')}
     if(d.items.every(i=>i.parameters.length&&i.parameters.every(p=>p.position!==undefined&&!p.auxiliary)))revise({...pack,id:'',definition:copy})
     else edit({draft:copy})
   }}>Duplicar</button>}
   {canManage&&<button className="button" disabled={busy} onClick={()=>d.items.every(i=>i.parameters.length&&i.parameters.every(p=>p.position!==undefined&&!p.auxiliary))?revise(pack):edit({draft:d,previousId:id})} title="Criar nova versão preservando a atual">Editar</button>}
  </article>})}
  <details className="setup-import"><summary>Configuração avançada · conjuntos de partida</summary>
  {starters(matrix,methods).map(d=><article className="bench-method-card" key={d.name}>
   <div><strong>{d.name}</strong>{d.items.map(item=><p key={item.name}>{item.name} · {eligibleVersions(item,methods).map(describe).join(' / ')||pending}</p>)}</div>
   {canManage&&<button className="button" disabled={busy} onClick={()=>edit({draft:d})}>Configurar pacote</button>}
  </article>)}
  </details>
  {draft&&<Modal title="Configurar pacote" onClose={()=>!busy&&edit(undefined)}>
   <form className="service-package" onSubmit={async e=>{
    e.preventDefault()
    const definition={...draft,items:draft.items.map(item=>{
     const method=source(item)
     if(!method)return item
     return {...item,methodId:method.id,parameters:(item.parameters.length?item.parameters:compose(outputs(method))).map(p=>({...p,analyticalMethod:outputs(method).find(f=>f.key===p.key)?.method||undefined}))}
    })}
    if(await send({action:'publish-package',definition,previousId:editor.previousId}))edit(undefined)
   }}>
    <div className="form-grid">{Object.entries({name:'Nome',origin:'Origem',purpose:'Finalidade',source:'Fonte da referência',validFrom:'Vigente desde',validUntil:'Vigente até'} as const).map(([k,label])=>
     <label className="field" key={k}>{label}<input type={k.startsWith('valid')?'date':'text'} maxLength={120} required={['name','purpose'].includes(k)}
      value={String(draft[k as keyof PackageDefinition]??'')} onChange={e=>update({[k]:e.target.value|| (k.startsWith('valid')?undefined:'')})}/></label>)}</div>
    {draft.items.map((item,i)=>{
     const method=source(item)
     return <fieldset key={i}><legend>{item.name||'Novo ensaio'}</legend>
      <label className="field">Escopo<input required maxLength={120} value={item.name} onChange={e=>change(i,{name:e.target.value})}/></label>
      <label className="field">Versão aprovada do laboratório<select value={method?.id??''} onChange={e=>{
       const m=available.find(m=>m.id===e.target.value)
       const next=packageItem(item.name||m?.definition.name||'',m,item.required)
       if(method&&m&&m.familyId===item.familyId)next.parameters=compose(outputs(m).filter(f=>item.parameters.some(p=>compatibleField(p,f))),item.parameters)
       change(i,next)
      }}><option value="">Pendente de configuração</option>
       {available.map(m=><option key={m.id} value={m.id}>{describe(m)}</option>)}
      </select></label>
      {!method&&<p>{item.name} · {pending}. Escolha uma versão ou abra Métodos do laboratório.</p>}
      <label><input type="checkbox" checked={item.required} onChange={e=>change(i,{required:e.target.checked})}/> Ensaio obrigatório</label>
      {method&&<ServiceParameters method={method} parameters={item.parameters} onChange={parameters=>change(i,{parameters,methodId:method.id})}/>}
      <button type="button" className="button small" disabled={!i} onClick={()=>{
       const items=[...draft.items]
       items.splice(i-1,0,...items.splice(i,1))
       update({items})
      }}>Mover acima</button>
      <button type="button" className="button small" onClick={()=>update({items:draft.items.filter((_,j)=>i!==j)})}>Remover ensaio</button>
     </fieldset>
    })}
    <button type="button" className="button" disabled={draft.items.length>=24} onClick={()=>update({items:[...draft.items,packageItem('')]})}>Adicionar ensaio</button>
    {!!overlaps.length&&<p role="status">Parâmetros em mais de uma ficha · {overlaps.join(', ')}. Confira as origens ao preparar o laudo.</p>}
    {error&&<p role="alert">{error}</p>}
    {!!incomplete.length&&<p role="alert">Sem método analítico explícito · {incomplete.join(', ')}. Configure uma versão em Métodos do laboratório.</p>}
    <button className="button primary" disabled={busy||!!incomplete.length||!draft.items.length||draft.items.some(item=>item.familyId&&(!source(item)||!eligibleVersions(item,methods).length))}>Aprovar composição e referências</button>
   </form>
  </Modal>}
 </>
}

export function PackagePlanning({contracted,packages,methods,samples,busy,catalog,assign,initial}:Props&{
 contracted?:BenchPackage;samples:BenchSample[];catalog:string;initial?:string;assign:(body:object)=>Promise<void>
}){
 const [id,select]=useState(contracted?.id??'')
 if(contracted&&!packages.some(p=>p.id===contracted.id))packages=[contracted,...packages]
 const [sampleId,sample]=useState(initial??'')
 const pack=packages.find(p=>p.id===id)
 const target=samples.find(s=>s.id===sampleId)
 if(!packages.length)return <p>Nenhum pacote nesta matriz. <Link to={catalog}>Configurar no catálogo</Link></p>
 return <section className="bench-method-group">
  <h3>Planejar por ficha</h3>
  {contracted&&<p>Contratada na OS · {contracted.definition.name} · v{contracted.version} · {contracted.definition.source}</p>}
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
 const overlaps=overlapLabels(chosen)
 const problems:string[]=[]
 for(const row of chosen){
  if(!row.method){
   const previous=methods.find(m=>m.id===row.item.methodId)
   const missing=previous&&row.item.parameters.find(p=>!outputs(previous).some(f=>compatibleField(p,f)))
   problems.push(row.item.name+' · '+(missing?'Parâmetro incompatível '+missing.key:row.versions.length?'Escolha a versão aprovada':'Versão aprovada indisponível'))
   continue
  }
  if(row.item.parameters.length&&!row.parameterKeys.length)problems.push(row.item.name+' · Selecione ao menos um parâmetro')
  if(target?.benchAssays.some(a=>a.packageId!==pack.id&&methods.find(m=>m.id===a.methodId)?.familyId===row.item.familyId))
   problems.push(row.item.name+' · Esta amostra já tem uma atribuição desta família. Confira a ficha existente.')
  if(row.method.definition.kind==='SOIL'&&items.some(v=>v.item.parameters.some(p=>p.key.startsWith('soil-')))){
   const inputs=inputsFor(row.method,row.parameterKeys)
   const candidates=chosen.filter(v=>v.method?.definition.reportPanel==='SOIL_PRIMARY')
   const compatible=(v:typeof row,input:typeof inputs[number])=>{
    const field=row.method?.fields.find(f=>f.key===input.key)
    const unit=v.method?.fields.find(f=>f.key===input.primary)?.unit
    return v.parameterKeys.includes(input.primary)&&!!unit&&(unit===field?.unit||unit===field?.alternativeUnit)
   }
   if(inputs.length&&!candidates.some(v=>inputs.every(input=>compatible(v,input)))){
    const best=candidates.map(v=>inputs.filter(input=>!compatible(v,input))).sort((a,b)=>a.length-b.length)[0]??inputs
    problems.push(row.item.name+' · Inclua na mesma ficha primária, com unidade compatível, '+[...new Set(best.map(v=>row.method?.fields.find(f=>f.key===v.key)?.label))].join(', '))
   }
  }
 }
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
    {[p.reportGroup,outputs(method).find(f=>f.key===p.key)?.label,p.unit,p.analyticalMethod||outputs(method).find(f=>f.key===p.key)?.method||'Sem método analítico explícito',p.required?'Obrigatório':'Opcional',p.auxiliary?'Entrada auxiliar':p.reference].filter(Boolean).join(' · ')}
   </label>)}
  </fieldset>)}
  {!!overlaps.length&&<p role="status">Parâmetros em mais de uma ficha · {overlaps.join(', ')}. Confira as origens no laudo.</p>}
  {!!problems.length&&<div role="alert">{problems.map((problem,i)=><p key={i}>{problem}</p>)}<Link to={catalog}>Ver métodos e pacotes</Link></div>}
  <button className="button primary" disabled={busy||!!problems.length||expired||!target||!chosen.length||chosen.some(v=>!v.method||v.item.parameters.length&&!v.parameterKeys.length)}
   onClick={()=>void assign({sampleId:target?.id,packageId:pack.id,choices:chosen.map(v=>({methodId:v.method?.id,parameterKeys:v.parameterKeys}))})}>
   Confirmar versões e atribuir {chosen.length} ensaio(s){target?' a '+target.identification:''}
  </button>
 </>
}
