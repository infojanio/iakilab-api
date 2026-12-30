import './analysis-setup.css'
import { ArrowRight, BookOpen, History, Pencil, Plus, Search, FlaskConical } from 'lucide-react'
import { serviceSource } from '../services/technical-catalog'
import { ParameterSelection } from './ParameterSelection'
import { documentaryReview, selectedFields, parseCases } from '../services/analysis-setup'
import { suggestions, form } from '../services/analytical'
import {GuidedPackage} from './GuidedPackage'
import {pilots, starterPackages} from '../services/pilots'
import {PackageCatalog} from './BenchPackages'
import { useState } from 'react'
import { benchMatrix, benchMatrixLabels, emptyReadings, type BenchField, type BenchReadings,
 type BenchSample, type BenchView, type Calculation, type Method, type MethodDefinition } from '../services/bench'
import { BenchMemory } from './BenchMemory'
import { Modal } from './common'

const methodStages={DRAFT:'Rascunho',REVIEW:'Aguardando aprovação',APPROVED:'Aprovada',ARCHIVED:'Arquivada'}

type Send=(body:object,refresh?:boolean)=>Promise<unknown>

function referenceKey(value:string) {
 const text=value.trim()
 const parsed=/^([<>≤≥])?\s*(-?)(\d+)(?:[.,](\d+))?$/.exec(text)
 if(!parsed)return text.toLocaleLowerCase('pt-BR')
 const [,qualifier,sign,whole,fraction='']=parsed
 const integer=whole.replace(/^0+(?=\d)/,'')
 const decimals=fraction.replace(/0+$/,'')
 return (qualifier??'')+(integer==='0'&&!decimals?'':sign)+integer+(decimals?'.'+decimals:'')
}

export function MethodCatalog({lab,matrix,packages,methods,templates,samples,canManage,busy,error,clearError,send}:{
 lab?:string;matrix:keyof typeof benchMatrixLabels;packages:BenchView['packages'];methods:Method[];templates:BenchView['templates'];samples:BenchSample[];canManage:boolean
 busy:boolean;error:string;clearError:()=>void;send:Send
}) {
 const [revision,revise]=useState<BenchView['packages'][number]>()
 const [copy,setCopy]=useState<MethodDefinition>()
 const [selection,setSelection]=useState(new Set<string>())
 const [caseText,setCaseText]=useState('')
 const [caseError,setCaseError]=useState('')
 const [imported,setImported]=useState<Record<string,string>>({})
 const [tab,setTab]=useState(canManage&&lab&&!packages.length?1:4)
 const [search,find]=useState('')
 const [filter,filterBy]=useState('')
 const [procedure,selectProcedure]=useState('')
 const [message,notify]=useState('')
 const [detail,showDetail]=useState('')
 const [extra,expand]=useState('')
 const admin=canManage&&!!lab
 const tabs = [
  {id:4,label:'Minhas fichas'}, {id:1,label:'Catálogo de modelos'},
  ...(admin?[{id:5,label:'Rascunhos'}]:[]),
  {id:0,label:'Métodos analíticos'}, {id:6,label:'Cálculos de bancada'}
 ]
 const calculations=tab===6
 const sources=templates.filter(t=>(t.definition.kind!=='DIRECT')===calculations)
 const reference=sources.find(t=>t.definition.name===procedure)??sources[0]
 const families=new Map<string,Method[]>()
 for(const m of methods)families.set(m.familyId,[...families.get(m.familyId)??[],m].sort((a,b)=>b.version-a.version))
 const current=[...families.values()].map(group=>group[0])
 const approved=[...families.values()].filter(group=>group.some(m=>(m.definition.kind!=='DIRECT')===calculations&&m.stage==='APPROVED')).length
 const visible=current.filter(m=>(m.definition.kind!=='DIRECT')===calculations).filter(m=>(!filter||m.stage===filter)&&[m.definition.name,m.definition.reference,...m.fields.flatMap(f=>[f.label,f.method])].join(' ').toLowerCase().includes(search.toLowerCase().trim()))
 .sort((a,b)=>a.definition.name.localeCompare(b.definition.name,'pt-BR'))


 function openTab(next:number) {
  revise(undefined)
  notify('')
  expand('')
  clearError()
  requestAnimationFrame(()=>document.querySelector('.analysis-panel')?.scrollIntoView({block:'start'}))
  if(next!==tab){find('');filterBy('')}
  setTab(next)
 }
 const [definition,setDefinition]=useState<MethodDefinition>()
 const invalidLimits=definition?.parameters?.some(f=>Number(f.detectionLimit)>Number(f.quantificationLimit))
 const [target,setTarget]=useState<Method>()
 const [reason,setReason]=useState('')
 const [readings,setReadings]=useState<BenchReadings>(emptyReadings)
 const [simulation,setSimulation]=useState<Calculation>()
 const [expected,setExpected]=useState<Record<string,string>>({})
 const [testMethod,setTestMethod]=useState<Method>()
 const [archive,setArchive]=useState<Method>()
 const [review,setReview]=useState<Method>()
 const positions=[...methods].sort((a,b)=>
  Number(b.stage==='APPROVED')-Number(a.stage==='APPROVED')||
  Number(a.stage==='ARCHIVED')-Number(b.stage==='ARCHIVED')||
  a.definition.name.localeCompare(b.definition.name,'pt-BR')||
  a.definition.reference.localeCompare(b.definition.reference,'pt-BR')||
  b.version-a.version||a.id.localeCompare(b.id))
 const usage=new Map<string,Set<string>>()
 for(const sample of samples) for(const assay of sample.benchAssays) {
  const codes=usage.get(assay.methodId)??new Set<string>()
  codes.add(sample.identification);usage.set(assay.methodId,codes)
 }

 function startTest(method:Method) {
  clearError();setDefinition(undefined);setTestMethod(method);setCaseText('');setImported({});setCaseError('')
  setReadings(emptyReadings());setExpected({});setSimulation(undefined)
 }
 function closeEditor() {
  if(busy)return
  clearError();setDefinition(undefined);setTestMethod(undefined);setReview(undefined);setArchive(undefined)
 }
 function edit(definition:MethodDefinition,method?:Method) {
  showDetail('');clearError();setTestMethod(undefined);setDefinition(structuredClone(definition));setTarget(method);setReason(method?.stage==='DRAFT'?method.reason:method?'':'Configuração inicial')
 }
 function configure(field:BenchField,code:string,existing?:Method){
  if(existing?.stage==='REVIEW'){clearError();setReview(existing);return}
  if(existing){edit(existing.definition,existing);return}
  const template=templates.find(t=>t.definition.kind==='DIRECT'&&t.definition.reportPanel&&t.fields.some(f=>f.key===field.key))
   ??templates.find(t=>t.definition.kind==='DIRECT'&&t.definition.reportPanel)
  if(!template)return
  const draft=methods.find(m=>m.stage==='DRAFT'&&m.definition.parameters?.some(f=>f.key===field.key&&f.method===code&&f.unit===field.unit&&f.expression===field.expression))
  if(draft){edit(draft.definition,draft);return}
  edit({...template.definition,name:(field.label+' · '+(code||'Procedimento local')).slice(0,120),
   parameters:[{...field,method:code,required:true}],reference:matrix==='SOIL'&&field.key.startsWith('soil-')?template.definition.reference:code})
 }
 function editField(index:number,patch:Partial<BenchField>) {
  if(definition?.parameters)setDefinition({...definition,parameters:definition.parameters.map((field,i)=>i===index?{...field,...patch}:field)})
 }
 const soilDefaults=templates.find(template=>template.definition.reportPanel==='SOIL_PRIMARY')?.definition.parameters??[]
 const missingSoilParameters=definition?.reportPanel==='SOIL_PRIMARY'?
  soilDefaults.filter(field=>!definition.parameters?.some(current=>current.key===field.key||
   (current.label===field.label&&current.unit===field.unit))):[]
 const settings={name:'Nome do ensaio',reference:'Referência do procedimento',criteria:'Critérios de aceitação'}
 function renderMethod(method:Method) {
  const latest=!methods.some(row=>row.familyId===method.familyId&&row.version>method.version)
  const codes=usage.get(method.id)
  return <article className="bench-method-card" key={method.id}>
   <div>

    <h3>{method.definition.name} <small>v{method.version}</small></h3>
    {method.definition.reportPanel==='SOIL_PRIMARY'&&<p>Registro de resultados primários</p>}
    <p><strong>{method.definition.reference}</strong></p>
    <p>{method.definition.kind==='DIRECT'?'Registro final':'Cálculo por leituras'} · {method.fields.length} entradas</p>
    <details><summary>Ver parâmetros</summary>{method.fields.map(f=><p key={f.key}>{[f.label,f.key,f.method,f.expression,f.unit,f.reference].filter(Boolean).join(' · ')}</p>)}</details>
    <div className="bench-method-status">
     <span className={'bench-state bench-state-'+method.stage.toLowerCase()}>
      {method.stage==='APPROVED'?'Versão aprovada':methodStages[method.stage]}
     </span>
     {!!method._count?.assays&&<span className="bench-state bench-state-in-use">Em uso · {method._count.assays} atribuição(ões)</span>}
     {codes&&<span className="bench-state bench-state-in-use">Em uso nesta OS</span>}
    </div>
    {codes&&<p className="bench-method-samples">Amostras: {[...codes].sort((a,b)=>a.localeCompare(b,'pt-BR')).join(', ')}</p>}
   </div>
   <div className="order-row-actions">
    {canManage&&method.stage==='DRAFT'&&<>
     <button className="button primary" disabled={busy} onClick={()=>startTest(method)}>{documentaryReview(method.definition)?'Conferir documentação':'Testar caso conhecido'}</button>
     <button className="button" disabled={busy} onClick={()=>edit(method.definition,method)}>Editar método</button>
    </>}
    {method.evidence&&<button className={method.stage==='REVIEW'?'button primary':'button'} disabled={busy}
     onClick={()=>{clearError();setReview(method)}}>{method.stage==='REVIEW'?'Revisar para aprovação':'Ver evidência aprovada'}</button>}
    {canManage&&latest&&['APPROVED','ARCHIVED'].includes(method.stage)&&<button className="button" disabled={busy}
     title="A edição cria uma nova versão e preserva a atual" onClick={()=>edit(method.definition,method)}><Pencil size={14}/> Editar método</button>}
    {method.stage==='APPROVED'&&canManage&&<button className="button" disabled={busy}
     onClick={()=>{clearError();setArchive(method)}}>Arquivar</button>}
   </div>
  </article>
 }
 const output=simulation?.results.filter(row=>row.display!==null)??[]
 const differs=(key:string,display:string|null)=>referenceKey(expected[key]??'')!==referenceKey(display??'')
 const matches=output.length>0&&output.every(row=>!differs(row.key,row.display))
 return <>
  <div className="analysis-flow">
  <nav className="sheet-nav" aria-label="Fichas e configurações técnicas">
    {tabs.map(({id,label})=><button key={id} disabled={busy} aria-current={tab===id?'page':undefined}
      onClick={()=>openTab(id)}>{label}{id===4?' ('+packages.length+')':''}</button>)}
    {tab===2&&<span aria-current="page">Ficha em edição</span>}
  </nav>
  <div className="flow-tools">
    <button aria-expanded={extra==='sources'} onClick={()=>expand(extra==='sources'?'':'sources')}><BookOpen size={15}/> Referências e critérios</button>
    <button aria-expanded={extra==='history'} onClick={()=>expand(extra==='history'?'':'history')}><History size={15}/> Histórico</button>
  </div>
  {message&&<p role="status" className="flow-success">{message}</p>}
  {extra==='history'&&<section className="flow-extra">
   <h3>Versões dos métodos</h3>
   {!positions.length&&<p>Nenhuma versão registrada nesta matriz.</p>}
   {positions.map(m=><details key={m.id} className="setup-history">
    <summary>{m.definition.name} · v{m.version} · {methodStages[m.stage]}</summary>
    <p>Motivo da alteração — {m.reason}</p>
    {m.approvedAt&&<p>Aprovação em {new Date(m.approvedAt).toLocaleString('pt-BR')}</p>}
    <p>Referência — {m.definition.reference}</p>
    <p>Aceitação — {m.definition.criteria}</p>
    {m.definition.formulaNote&&<p>Fórmula — {m.definition.formulaNote}</p>}
    {m.definition.qualityControl&&<p>Controle de qualidade — {m.definition.qualityControl}</p>}
    {m.definition.parameters?.map(f=><p key={f.key}>{f.label} · {f.unit} · {f.method}
     {f.detectionLimit&&' · LD '+f.detectionLimit}{f.quantificationLimit&&' · LQ '+f.quantificationLimit}</p>)}
   </details>)}
  </section>}
  {extra==='sources'&&<section className="flow-extra">
   <p>Confira a edição, o contexto e a vigência de cada fonte. Ajuste os critérios ao personalizar a ficha ou ao criar uma nova versão.</p>
   {[...starterPackages,...pilots].filter(p=>p.matrix===matrix).map(p=><article className="setup-source" key={p.name}><strong>{p.name}</strong><span>{serviceSource(p.name)||p.source||'Definir conforme o uso'}</span><small>{p.context}</small></article>)}
   {packages.map(({id,definition:d,version})=><details key={id}><summary>{d.name} · v{version} · {d.source||'Referência pendente'}</summary>
    <p>{[d.origin,d.purpose,d.validFrom,d.validUntil].filter(Boolean).join(' · ')}</p>
    {d.items.flatMap(item=>item.parameters.map(p=><p key={item.methodId+p.key}>{methods.find(m=>m.id===item.methodId)?.fields.find(f=>f.key===p.key)?.label||p.key} · {p.unit} · {p.reference||'Critério ainda não confirmado'}</p>))}
   </details>)}
  </section>}
  {admin&&<GuidedPackage tab={tab} go={openTab} published={name=>{openTab(4);notify('Ficha publicada · '+name+'. Confira a composição e a vigência abaixo.')}} revision={revision} key={lab+matrix} batch={(template,fields)=>{edit({...template,parameters:structuredClone(fields)})}} configure={configure} {...{matrix,lab,templates,methods,busy,error,send,packages}}/>}
  {tab===4&&<PackageCatalog lab={lab} revise={pack=>{openTab(2);revise({...pack})}} {...{methods,packages,matrix,busy,canManage,send,error}}/>}
  {tab===1&&!admin&&<>
   <h3>Modelos de ficha</h3>
   {[...starterPackages,...pilots].filter(p=>p.matrix===matrix).map(p=><article className="bench-method-card library-card" key={p.name}>
    <div><h3>{p.name}</h3><p>{p.source}</p><small>{p.context}</small></div>
   </article>)}
   {!templates.length&&<p>Nenhum modelo disponível para esta matriz.</p>}
   {templates.map(({definition:d,fields,serviceFields})=>{
    const parameters=serviceFields?.length?serviceFields:fields

    return <article className="bench-method-card library-card" key={d.name}>
     <div>
      <h3>{d.name}</h3>
      <p>{d.kind==='DIRECT'?'Registro de resultados':'Cálculo a partir de leituras'}</p>
      <details>
       <summary>Ver parâmetros ({parameters.length})</summary>
       {d.reference&&<p>Referência do procedimento {d.reference}</p>}
       {d.criteria&&<p>Critérios do procedimento {d.criteria}</p>}
       <div className="table-wrap"><table>
        <thead><tr><th>Parâmetro</th><th>Unidade</th><th>Método</th><th>Referência</th></tr></thead>
        <tbody>{parameters.map(f=><tr key={f.key}>
         <td>{f.label}</td><td>{f.unit||'—'}</td><td>{f.method||'—'}</td>
         <td>{[f.reference,f.referenceA,f.referenceB].filter(Boolean).join(' · ')||'—'}</td>
        </tr>)}</tbody>
       </table></div>
       {serviceFields?.length&&<details>
        <summary>Ver entradas da ficha</summary>
        <ul>{fields.map(f=><li key={f.key}>{[f.label,f.unit,f.method,f.reference].filter(Boolean).join(' · ')}</li>)}</ul>
       </details>}
      </details>
     </div>
    </article>
   })}
  </>}
  {(tab===0||tab===6)&&<>
  {admin&&reference&&<section className="new-procedure">
   <div className="flow-heading"><div><h2>Cadastrar método</h2><p> {calculations?'Configure as entradas e verifique o cálculo com um caso conhecido.':'Escolha o procedimento e confira a documentação dos resultados diretos.'}</p></div><FlaskConical size={26}/></div>
   <div className="procedure-start"><label>Procedimento de referência
   <select value={reference.definition.name} onChange={e=>selectProcedure(e.target.value)}>
    {sources.map(t=><option key={t.definition.name}>{t.definition.name}</option>)}
   </select></label>
   <button className="button primary" disabled={busy} onClick={()=>{
     const d=reference.definition
     if(!d.parameters?.length)return edit(d)
     setSelection(new Set(d.parameters.map(f=>f.key)));setCopy(d)
   }}><Plus size={16}/> Cadastrar método</button></div>
   <small>{reference.fields.length} entradas · {reference.definition.kind==='DIRECT'?'Registro de resultados':'Cálculo a partir de leituras'}</small>
  </section>}
  <div className="flow-heading"><div><h2>{calculations?'Cálculos de bancada':'Métodos analíticos'}</h2><p>{visible.length} na lista · {approved} famílias com aprovação nesta matriz</p></div>
  {admin&&<button className="button primary" disabled={busy} onClick={()=>openTab(1)}>Escolher modelo <ArrowRight size={16}/></button>}</div>
  <div className="flow-filters"><label><Search size={16}/><input type="search" aria-label="Pesquisar métodos" placeholder="Buscar método, código ou parâmetro" value={search} onChange={e=>find(e.target.value)}/></label>
   <select aria-label="Situação da versão mais recente" value={filter} onChange={e=>filterBy(e.target.value)}><option value="">Todas as situações</option>{Object.entries(methodStages).map(([id,title])=><option key={id} value={id}>{title}</option>)}</select></div>
  {!visible.length&&<p>{methods.length?'Nenhum método encontrado para esse filtro.':'Nenhum método cadastrado nesta matriz.'}</p>}
  <div className="bench-method-list">
  {visible.map(m=>{
   const previous=families.get(m.familyId)!.slice(1)
   const active=previous.find(v=>v.stage==='APPROVED')
   return <div key={m.familyId} className="method-family">{renderMethod(m)}
   {active&&<p className="flow-callout">Versão aprovada disponível · {active.definition.name} v{active.version} · {active.definition.reference}</p>}
   {!!previous.length&&<details><summary>Versões anteriores ({previous.length}){previous.some(p=>p.stage==='APPROVED')?' · há versão aprovada em uso ou disponível':''}</summary>{previous.map(renderMethod)}</details>}</div>
  })}</div>
  </>}
  </div>
  {copy&&copy.parameters&&<Modal title={copy.name} onClose={()=>setCopy(undefined)}>
    <ParameterSelection fields={copy.parameters} selected={selection} change={setSelection}/>
    <div className="modal-actions"><button type="button" className="button" onClick={()=>setCopy(undefined)}>Cancelar</button>
    <button className="button primary" disabled={!selection.size} onClick={()=>{
      edit({...copy,parameters:selectedFields(copy.parameters!,selection).map(f=>{
        const suggestion=suggestions(f.key,f.unit)[0]
        return {...f,method:f.method||(suggestion?.prefill?suggestion.code:undefined)}
      })});setCopy(undefined)
    }}>Configurar método com {selection.size} parâmetros</button></div>
  </Modal>}
  {definition&&<Modal title={(target?.stage==='DRAFT'?'Editar configuração':target?'Configurar nova versão':'Configurar método')+' · '+benchMatrixLabels[benchMatrix(definition)]} onClose={closeEditor}>
   <form className="form-grid method-setup" onInvalidCapture={event=>{const el=(event.target as HTMLElement).closest('fieldset');if(el)showDetail(el.dataset.parameter??'')}} onSubmit={async event=>{
    event.preventDefault()
    if(invalidLimits)return
    const command=target?.stage==='DRAFT'?{action:'configure',id:target.id,revision:target.revision}:{action:'create',previousId:target?.id}
    const saved=await send({...command,definition,reason}) as Method|undefined
    if(saved) {
     find('');filterBy('');if(tab!==2)openTab(saved.definition.kind==='DIRECT'?0:6)
     setDefinition(undefined)
     if((event.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='test') startTest(saved)
    }
   }}>
   <p className="full-width setup-note"> {target&&target.stage!=='DRAFT'&&<strong>A edição cria a versão {target.version+1} e mantém a anterior. </strong>} {documentaryReview(definition)?'Registro direto. Confira a documentação antes da revisão técnica.':'Esta versão exige verificação com um caso conhecido.'}</p>
   {Object.entries(settings).map(([key,label])=><label className="field" key={key}>{label}
    <input required maxLength={120} value={String(definition[key as keyof MethodDefinition])}
     onChange={event=>setDefinition({...definition,[key]:event.target.value})}/></label>)}
   <label className="field">Casas decimais<input type="number" min={0} max={8} required value={definition.decimals}
    onChange={event=>setDefinition({...definition,decimals:Number(event.target.value)})}/></label>
   <details className="full-width setup-history">
    <summary>Fórmulas e controle de qualidade</summary>
    <p>Documente a versão do procedimento. Os cálculos automáticos continuam usando as fórmulas implementadas na bancada.</p>
    {(['formulaNote','qualityControl'] as const).map(key=><label className="field" key={key}>
     {key==='formulaNote'?'Fórmula e variáveis':'Controle de qualidade'}
     <textarea maxLength={500} value={definition[key]??''} onChange={e=>setDefinition({...definition,[key]:e.target.value.trim()?e.target.value:undefined})}/>
    </label>)}
   </details>
   {target&&<label className="field">Motivo<input required value={reason} onChange={event=>setReason(event.target.value)}/></label>}
   {definition.reportPanel&&!!definition.parameters?.length&&<div className="full-width setup-table">
    <h3>Parâmetros do método · {definition.parameters.length}</h3>
    <p>Confirme o código e a revisão da técnica de cada linha. Defina os limites de comparação ao personalizar a ficha, conforme a finalidade da ficha.</p>
    <table><thead><tr><th>Parâmetro</th><th>Unidade e expressão</th><th>Método analítico</th><th>Obrigatório</th><th>Opções</th></tr></thead>
    <tbody>{definition.parameters.map((f,i)=><tr key={f.key}>
      <td>{f.label}</td><td>{form(f)}</td>
      <td><input aria-label={'Técnica de '+f.label} maxLength={120} placeholder="Código e revisão" list={'codes-'+i} value={f.method??''} onChange={e=>editField(i,{method:e.target.value})}/>
        <datalist id={'codes-'+i}>{suggestions(f.key,f.unit).filter(v=>v.prefill).map(v=><option key={v.code} value={v.code}>{v.source}</option>)}</datalist></td>
      <td><input type="checkbox" aria-label={'Exigir '+f.label} checked={f.required} onChange={e=>editField(i,{required:e.target.checked})}/></td>
      <td><button type="button" className="button small" onClick={()=>{showDetail(detail===f.key?'':f.key)
       if(detail!==f.key)requestAnimationFrame(()=>document.getElementById('field-'+i)?.scrollIntoView({block:'nearest'}))}}>{detail===f.key?'Fechar':'Detalhes'}</button></td>
    </tr>)}</tbody></table></div>}
   {definition.parameters?.map((parameter,index)=><fieldset data-parameter={parameter.key} hidden={!!definition.reportPanel&&detail!==parameter.key} id={'field-'+index} tabIndex={-1} key={parameter.key}><legend>{index+1} · {parameter.label||parameter.key}</legend>
    {definition.reportPanel&&<>
     <button type="button" className="button small" disabled={!index} onClick={()=>{
      const parameters=[...definition.parameters!]
      parameters.splice(index-1,0,...parameters.splice(index,1))
      setDefinition({...definition,parameters})
     }}>Mover acima</button>
     <label className="field">Casas no laudo (vazio mantém o valor)<input type="number" min={0} max={8} value={parameter.precision??''}
      onChange={e=>editField(index,{precision:e.target.value===''?undefined:Number(e.target.value)})}/></label>
    </>}
    {definition.reportPanel==='WATER'&&<>
     <label className="field">Expressão<select required value={parameter.expression??''} onChange={e=>{
      const expression=e.target.value as BenchField['expression']
      const micro=['PRESENCE','NMP','UFC'].includes(expression!)
      const volume=micro?parameter.volume||'100 mL':undefined
      editField(index,{expression,volume,...(['VISUAL','PRESENCE'].includes(expression!)&&{detectionLimit:undefined,quantificationLimit:undefined}),group:micro?'BACTERIOLOGICAL':'PHYSICOCHEMICAL',
       unit:volume?(expression==='PRESENCE'?'':expression+'/')+volume:parameter.volume?'':parameter.unit})
     }}><option value="">Selecione</option><option value="NUMERIC">Numérico</option><option value="LIMIT">Numérico ou limite</option>
      <option value="VISUAL">Avaliação visual</option><option value="PRESENCE">Presença ou ausência</option><option>NMP</option><option>UFC</option></select></label>
     {parameter.volume!==undefined&&<label className="field">Volume de referência<input required maxLength={24} value={parameter.volume}
      onChange={e=>editField(index,{volume:e.target.value,unit:(parameter.expression==='PRESENCE'?'':parameter.expression+'/')+e.target.value})}/></label>}
    </>}
    <label className="field">Nome<input required value={parameter.label} onChange={e=>editField(index,{label:e.target.value})}/></label>
    <label className="field">Unidade<input readOnly={parameter.volume!==undefined} value={parameter.unit} onChange={e=>editField(index,{unit:e.target.value})}/></label>
    {parameter.expression!=='VISUAL'&&parameter.expression!=='PRESENCE'&&<>
     {(['detectionLimit','quantificationLimit'] as const).map(key=><label className="field" key={key}>
      {key==='detectionLimit'?'Limite de detecção (LD)':'Limite de quantificação (LQ)'} {parameter.unit}
      <input inputMode="decimal" pattern="[0-9]{1,9}([.,][0-9]{1,12})?" title="Informe um número não negativo"
       value={parameter[key]??''} onChange={e=>editField(index,{[key]:e.target.value.replace(',','.')||undefined})}/>
     </label>)}
     {Number(parameter.detectionLimit)>Number(parameter.quantificationLimit)&&<p role="alert">O LD deve ser menor ou igual ao LQ.</p>}
    </>}
    <label><input type="checkbox" checked={parameter.required} onChange={e=>editField(index,{required:e.target.checked})}/> Obrigatório</label>
    {definition.reportPanel==='SOIL_PRIMARY'&&parameter.alternativeUnit&&<>
     <label><input type="checkbox" checked={parameter.dualUnit??false} onChange={e=>editField(index,{dualUnit:e.target.checked})}/>
      Aprovar apresentação também em {parameter.alternativeUnit}</label>
     <label className="field">Casas decimais<input type="number" min={0} max={8} value={parameter.decimals??definition.decimals}
      onChange={e=>editField(index,{decimals:Number(e.target.value)})}/></label>
    </>}
    {definition.reportPanel&&<>
     <label className="field">Método analítico · código e edição ou revisão<input maxLength={120} value={parameter.method??''} onChange={e=>editField(index,{method:e.target.value})}/></label>
     {parameter.reference && <p>Referência herdada do método · {parameter.reference}
       <small className="cell-sub">Confira o critério na ficha. Esta informação permanece no método para preservar o histórico.</small>
     </p>}
     {definition.reportPanel==='TREATED_WATER'&&<label className="field">Grupo<select value={parameter.group??'PHYSICOCHEMICAL'} onChange={e=>editField(index,{group:e.target.value as BenchField['group']})}>
      <option value="PHYSICOCHEMICAL">Físico-químico</option><option value="BACTERIOLOGICAL">Bacteriológico</option>
     </select></label>}
     {parameter.group==='BACTERIOLOGICAL'&&<>
      <label className="field">Critério A<input maxLength={120} value={parameter.referenceA??''} onChange={e=>editField(index,{referenceA:e.target.value})}/></label>
      <label className="field">Critério B<input maxLength={120} value={parameter.referenceB??''} onChange={e=>editField(index,{referenceB:e.target.value})}/></label>
     </>}
    </>}
    {definition.reportPanel&&<button type="button" className="button small" onClick={()=>setDefinition({...definition,
     parameters:[...definition.parameters??[],{...parameter,key:'p'+crypto.randomUUID().replaceAll('-',''),label:parameter.label+' · outra técnica',detectionLimit:undefined,quantificationLimit:undefined,method:'',reference:'',dualUnit:false,alternativeUnit:undefined}]})}>
     Adicionar como técnica distinta</button>}
    <button className="button small" type="button" onClick={()=>setDefinition({...definition,parameters:definition.parameters?.filter((_,i)=>i!==index)})}>Remover parâmetro</button>
   </fieldset>)}
   {missingSoilParameters.length>0&&<button className="button small" type="button" onClick={()=>setDefinition({...definition,
    parameters:[...definition.parameters??[],...missingSoilParameters]})}>Incluir parâmetros do modelo Solo</button>}
   {definition.kind==='DIRECT'&&<button className="button small bench-add-parameter" type="button" onClick={()=>{const key='p'+crypto.randomUUID().replaceAll('-','');showDetail(key);setDefinition({...definition,
    parameters:[...definition.parameters??[],{key,label:'',unit:'',required:true}]})}}>Adicionar novo parâmetro</button>}
   {definition.kind==='SOIL'&&(['sodium','massUnits','ratios'] as const).map((key,index)=><label key={key}>
    <input type="checkbox" checked={definition[key]} onChange={event=>setDefinition({...definition,[key]:event.target.checked})}/>
    {['Incluir sódio na SB','Aceitar mg/dm³ para K e Na','Reportar proporções com T'][index]}
   </label>)}
   {definition.kind==='PIGMENTS'&&<>
    {(['minimum','maximum'] as const).map((key,index)=><label className="field" key={key}>{index?'Absorbância máxima':'Absorbância mínima'}
     <input required value={definition[key]} onChange={e=>setDefinition({...definition,[key]:e.target.value.replace(',','.')})}/></label>)}
    <label><input type="checkbox" checked={definition.acceptOutOfRange} onChange={e=>setDefinition({...definition,acceptOutOfRange:e.target.checked})}/>
     Permitir revisão com alerta de faixa</label>
   </>}
   {error&&<p className="error full-width" role="alert">{error}</p>}
   <div className="modal-actions full-width">
    <button className="button" type="button" disabled={busy} onClick={closeEditor}>Cancelar</button>
    <button className="button" type="submit" disabled={busy||invalidLimits}>Salvar rascunho</button>
    <button className="button primary" type="submit" value="test" disabled={busy||invalidLimits}>{documentaryReview(definition)?'Salvar e conferir':'Salvar e testar'}</button>
   </div>
  </form></Modal>}
  {testMethod&&documentaryReview(testMethod.definition)&&<Modal title={'Conferência documental · '+testMethod.definition.name+' · v'+testMethod.version} onClose={closeEditor}>
   <p>{testMethod.definition.reference} · {testMethod.definition.criteria}</p>
   <DocumentFields definition={testMethod.definition}/>
   <p>Verifique a técnica e a unidade de cada resultado. A revisão documental não substitui a validação do procedimento.</p>
   {testMethod.definition.parameters?.some(f=>!f.method?.trim())&&<p role="alert">Informe a técnica de cada parâmetro em Editar método.</p>}
   {error&&<p className="error" role="alert">{error}</p>}
   <div className="modal-actions">
    <button className="button" disabled={busy} onClick={()=>edit(testMethod.definition,testMethod)}>Editar método</button>
    <button className="button primary" disabled={busy||testMethod.definition.parameters?.some(f=>!f.method?.trim())}
     onClick={async()=>{
      const result=await send({action:'submit-document',id:testMethod.id,revision:testMethod.revision}) as Method|undefined
      if(result){setTestMethod(undefined);setReview(result)}
     }}>Enviar para revisão técnica</button>
   </div>
  </Modal>}
  {testMethod&&!documentaryReview(testMethod.definition)&&<Modal title={'Testar '+testMethod.definition.name+' · v'+testMethod.version} onClose={closeEditor}>
   <p>Use um caso conhecido. Informe as leituras, calcule e confira os valores com a sua referência.</p>
   {testMethod.definition.kind==='DIRECT'&&<details className="setup-import">
     <summary>Importar caso conhecido de uma planilha</summary>
     <p>Cole três colunas sem cabeçalho, separadas por tabulação ou ponto e vírgula. Use valores esperados de uma fonte independente.</p>
     <label className="field">Parâmetro, leitura e valor esperado<textarea placeholder="pH;7,20;7,20" value={caseText} onChange={e=>setCaseText(e.target.value)}/></label>
     <button className="button" type="button" onClick={()=>{
       try{
        const data=parseCases(caseText,testMethod.fields)
        setReadings({...readings,cells:data.readings});setImported(data.expected);setExpected({});setSimulation(undefined);setCaseError('')
       }catch(e){setCaseError((e as Error).message)}
     }}>Preencher leituras e valores esperados</button>
     {caseError&&<p role="alert">{caseError}</p>}
   </details>}
   <form onSubmit={async event=>{
    event.preventDefault()
    const reply=await send({action:'simulate',definition:testMethod.definition,readings},false) as {calculation:Calculation}|undefined
    setSimulation(reply?.calculation);setExpected({...imported})
   }}>
    <h3>Leituras do caso conhecido</h3>
    <div className="form-grid">{testMethod.fields.map(field=><label key={field.key} className="field">
     {field.label}{field.unit?' · '+field.unit:''}{!field.required?' (opcional)':''}
     <input value={readings.cells[field.key]??''} aria-invalid={Boolean(simulation?.errors[field.key])}
      onChange={e=>{setSimulation(undefined);setReadings({...readings,cells:{...readings.cells,[field.key]:e.target.value}})}}/>
     {field.group==='BACTERIOLOGICAL'&&<small>{field.expression==='PRESENCE'?'Use Ausente ou Presente.':field.expression?'Informe a contagem ou o limite na unidade aprovada.':'Use Ausente, Presente ou um resultado quantitativo.'}</small>}
     {field.alternativeUnit&&!testMethod.definition.reportPanel&&<small>Para usar {field.alternativeUnit}, escreva a unidade após o valor.</small>}
     {simulation?.errors[field.key]&&<small className="error">{simulation.errors[field.key]}</small>}
    </label>)}
    {testMethod.definition.kind==='DIRECT'&&!testMethod.definition.reportPanel&&<label className="field">Data da leitura<input type="date" value={readings.date}
     onChange={e=>{setSimulation(undefined);setReadings({...readings,date:e.target.value})}}/></label>}
    </div>
    <button type="submit" className="button" disabled={busy}>Calcular simulação</button>
   </form>
   {simulation&&<section className="bench-test-output">
    <h3>Conferir o resultado do teste</h3>
    <p className="bench-test-help">Informe o valor esperado de cada parâmetro para este caso conhecido. Este teste verifica o cálculo. A validação analítica e suas evidências cabem ao responsável técnico.</p>
    {testMethod.definition.kind==='DIRECT'&&<p className="bench-test-help">
     Faixas de aceitação, como um intervalo de pH, são critérios do procedimento aplicável à amostra.
    </p>}
    {simulation.alerts.map(alert=><p key={alert}>{alert}</p>)}
    {simulation.missing.length>0&&<p role="status">Complete {simulation.missing.map(key=>testMethod.fields.find(field=>field.key===key)?.label??(key==='date'?'a data da leitura':key)).join(', ')} e calcule novamente.</p>}
    {simulation.blocked&&<p role="alert">Revise os alertas antes de enviar o método para aprovação.</p>}
    {output.length>0&&<table className="bench-test-comparison">
     <colgroup><col/><col className="bench-test-calculated"/><col className="bench-test-expected"/><col className="bench-test-verdict"/></colgroup>
     <thead><tr><th scope="col">Parâmetro</th><th scope="col">Calculado</th><th scope="col">Valor esperado</th><th scope="col">Conferência</th></tr></thead>
     <tbody>{output.map(row=>{
      const entered=expected[row.key]?.trim()
      const mismatch=Boolean(entered&&differs(row.key,row.display))
      return <tr key={row.key}>
       <th scope="row">{row.label}{row.unit&&<small className="cell-sub">{row.unit}</small>}</th>
       <td>{row.display}</td>
       <td><input aria-label={'Valor esperado · '+row.label} value={expected[row.key]??''}
        aria-invalid={mismatch} onChange={event=>setExpected({...expected,[row.key]:event.target.value})}/></td>
       <td><span className={mismatch?'bench-test-mismatch':undefined}>
        {entered?mismatch?'Diverge do cálculo':'Confere':'Aguardando valor'}
       </span></td>
      </tr>
     })}</tbody>
    </table>}
    {output.length>0&&<p className="bench-test-help" role="status">{matches?'Os valores esperados conferem.':
     output.some(row=>expected[row.key]?.trim()&&differs(row.key,row.display))?'Confira as divergências indicadas na tabela.':
     'Preencha os valores esperados para concluir a conferência.'}</p>}
    <details><summary>Ver memória da simulação</summary><BenchMemory data={simulation}/></details>
   </section>}
   {error&&<p className="error" role="alert">{error}</p>}
   <div className="modal-actions">
    <button className="button" disabled={busy} onClick={closeEditor}>{tab===2?'Voltar à ficha':'Voltar ao catálogo'}</button>
    <button className="button primary" disabled={busy||!matches||!simulation||simulation.blocked||!!simulation.missing.length||!!Object.keys(simulation.errors).length}
     onClick={async()=>{
      const submitted=await send({action:'submit',id:testMethod.id,revision:testMethod.revision,readings,
       expected:Object.fromEntries(output.map(row=>[row.key,row.display]))}) as Method|undefined
     if(submitted){setTestMethod(undefined);if(submitted.stage==='REVIEW'&&submitted.evidence)setReview(submitted)}
     }}>Enviar para aprovação técnica</button>
   </div>
  </Modal>}
  {review?.evidence&&<Modal title={(review.evidence.kind==='DOCUMENT'?'Revisão documental · ':'Caso conhecido · ')+review.definition.name+' · v'+review.version} onClose={closeEditor}>
   <p>{review.definition.reference} · {review.definition.criteria}</p>
   {review.definition.formulaNote&&<p>Fórmula — {review.definition.formulaNote}</p>}
   {review.definition.qualityControl&&<p>Controle de qualidade — {review.definition.qualityControl}</p>}
   {review.definition.parameters?.filter(f=>f.detectionLimit||f.quantificationLimit).map(f=>
    <p key={f.key}>{f.label} · LD {f.detectionLimit||'—'} · LQ {f.quantificationLimit||'—'} {f.unit}</p>)}
    {review.evidence.kind==='DOCUMENT'?<DocumentFields definition={review.evidence.definition}/>:<BenchMemory data={review.evidence.calculation}/>}
   {review.approvedAt&&<p>Aprovado em {new Date(review.approvedAt).toLocaleDateString('pt-BR')}.</p>}
   {error&&<p className="error" role="alert">{error}</p>}
   <div className="modal-actions">
    <button className="button" disabled={busy} onClick={closeEditor}>{tab===2?'Voltar à ficha':'Voltar ao catálogo'}</button>
    {canManage&&review.stage==='REVIEW'&&<button className="button primary" disabled={busy}
     onClick={async()=>{if(await send({action:'approve',id:review.id,revision:review.revision}))setReview(undefined)}}>Aprovar versão do método</button>}
   </div>
  </Modal>}
  {archive&&<Modal title={'Arquivar '+archive.definition.name+' · v'+archive.version+'?'} onClose={closeEditor}>
   <p>As fichas já vinculadas continuam disponíveis. Novas atribuições usarão uma versão aprovada disponível.</p>
   {error&&<p className="error" role="alert">{error}</p>}
   <div className="modal-actions">
    <button className="button" disabled={busy} onClick={closeEditor}>Cancelar</button>
    <button className="button primary" disabled={busy} onClick={async()=>{
     if(await send({action:'archive',id:archive.id,revision:archive.revision}))setArchive(undefined)
    }}>Arquivar versão</button>
   </div>
  </Modal>}

 </>
}

function DocumentFields({definition}:{definition:MethodDefinition}){
 return <div className="table-wrap"><table>
  <thead><tr><th>Parâmetro</th><th>Unidade e expressão</th><th>Técnica declarada</th></tr></thead>
  <tbody>{definition.parameters?.map(f=><tr key={f.key}><th scope="row">{f.label}</th><td>{form(f)}</td>
    <td>{f.method?.trim()||'Pendente'}</td></tr>)}</tbody>
 </table></div>
}
