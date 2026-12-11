import { useState } from 'react'
import { benchMatrix, benchMatrixLabels, emptyReadings, type BenchField, type BenchReadings,
 type BenchSample, type BenchView, type Calculation, type Method, type MethodDefinition } from '../services/bench'
import { BenchMemory } from './BenchMemory'
import { Modal } from './common'

const methodStages={DRAFT:'Rascunho',REVIEW:'Aguardando aprovação',APPROVED:'Aprovada',ARCHIVED:'Arquivada'}
const methodContext=(method:Method)=>method.fields.map(field=>field.label).join(', ')||method.definition.reference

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

export function MethodCatalog({methods,templates,samples,canManage,busy,error,clearError,send}:{
 methods:Method[];templates:BenchView['templates'];samples:BenchSample[];canManage:boolean
 busy:boolean;error:string;clearError:()=>void;send:Send
}) {
 const [definition,setDefinition]=useState<MethodDefinition>()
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
 const listed=positions.filter(method=>method.stage!=='ARCHIVED')
 const archived=positions.filter(method=>method.stage==='ARCHIVED')
 function startTest(method:Method) {
  clearError();setDefinition(undefined);setTestMethod(method)
  setReadings(emptyReadings());setExpected({});setSimulation(undefined)
 }
 function closeEditor() {
  if(busy)return
  clearError();setDefinition(undefined);setTestMethod(undefined);setReview(undefined);setArchive(undefined)
 }
 function edit(definition:MethodDefinition,method?:Method) {
  clearError();setTestMethod(undefined);setDefinition(structuredClone(definition));setTarget(method);setReason(method?.stage==='DRAFT'?method.reason:'')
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
    <small>Método {positions.indexOf(method)+1}</small>
    <h3>{method.definition.name} <small>v{method.version}</small></h3>
    {method.definition.reportPanel==='SOIL_PRIMARY'&&<p>Registro de resultados primários</p>}
    <p><strong>{method.definition.reference}</strong></p>
    <small>{methodContext(method)}</small>
    <div className="bench-method-status">
     <span className={'bench-state bench-state-'+method.stage.toLowerCase()}>
      {method.stage==='APPROVED'?'Aprovada para atribuição':methodStages[method.stage]}
     </span>
     {codes&&<span className="bench-state bench-state-in-use">Em uso nesta OS</span>}
    </div>
    {codes&&<p className="bench-method-samples">Amostras: {[...codes].sort((a,b)=>a.localeCompare(b,'pt-BR')).join(', ')}</p>}
   </div>
   <div className="order-row-actions">
    {canManage&&method.stage==='DRAFT'&&<>
     <button className="button primary" disabled={busy} onClick={()=>startTest(method)}>Testar caso conhecido</button>
     <button className="button" disabled={busy} onClick={()=>edit(method.definition,method)}>Editar configuração</button>
    </>}
    {method.evidence&&<button className={method.stage==='REVIEW'?'button primary':'button'} disabled={busy}
     onClick={()=>{clearError();setReview(method)}}>{method.stage==='REVIEW'?'Conferir teste':'Ver teste aprovado'}</button>}
    {canManage&&latest&&['APPROVED','ARCHIVED'].includes(method.stage)&&<button className="button" disabled={busy}
     onClick={()=>edit(method.definition,method)}>Nova versão</button>}
    {method.stage==='APPROVED'&&canManage&&<button className="button" disabled={busy}
     onClick={()=>{clearError();setArchive(method)}}>Arquivar</button>}
   </div>
  </article>
 }
 const output=simulation?.results.filter(row=>row.display!==null)??[]
 const differs=(key:string,display:string|null)=>referenceKey(expected[key]??'')!==referenceKey(display??'')
 const matches=output.length>0&&output.every(row=>!differs(row.key,row.display))
 return <>
  {canManage&&<div className="bench-catalog-models">
   <h3>Criar método a partir de um modelo</h3>
   <div className="order-row-actions">{templates.map(template=><button type="button" className="button" key={template.definition.name}
    disabled={busy} onClick={()=>edit(template.definition)}>Criar {template.definition.reportPanel==='SOIL_PRIMARY'?template.definition.name:template.definition.name.toLocaleLowerCase('pt-BR')}</button>)}</div>
  </div>}
  <div className="bench-method-list">
   {listed.map(renderMethod)}
   {!listed.length&&<p>Nenhum método ativo nesta matriz.</p>}
  </div>
  {archived.length>0&&<details className="bench-archived">
   <summary>Métodos arquivados</summary><div className="bench-method-list">{archived.map(renderMethod)}</div>
  </details>}
  {definition&&<Modal title={(target?.stage==='DRAFT'?'Editar configuração':target?'Configurar nova versão':'Configurar método')+' · '+benchMatrixLabels[benchMatrix(definition)]} onClose={closeEditor}>
   <form className="form-grid" onSubmit={async event=>{
    event.preventDefault()
    const command=target?.stage==='DRAFT'?{action:'configure',id:target.id,revision:target.revision}:{action:'create',previousId:target?.id}
    const saved=await send({...command,definition,reason}) as Method|undefined
    if(saved) {
     setDefinition(undefined)
     if((event.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='test') startTest(saved)
    }
   }}>
   {Object.entries(settings).map(([key,label])=><label className="field" key={key}>{label}
    <input required maxLength={120} value={String(definition[key as keyof MethodDefinition])}
     onChange={event=>setDefinition({...definition,[key]:event.target.value})}/></label>)}
   <label className="field">Casas decimais<input type="number" min={0} max={8} required value={definition.decimals}
    onChange={event=>setDefinition({...definition,decimals:Number(event.target.value)})}/></label>
   <label className="field">Motivo<input required value={reason} onChange={event=>setReason(event.target.value)}/></label>
   {definition.parameters?.map((parameter,index)=><fieldset key={parameter.key}><legend>Parâmetro {index+1}</legend>
    <label className="field">Nome<input required value={parameter.label} onChange={e=>editField(index,{label:e.target.value})}/></label>
    <label className="field">Unidade<input value={parameter.unit} onChange={e=>editField(index,{unit:e.target.value})}/></label>
    <label><input type="checkbox" checked={parameter.required} onChange={e=>editField(index,{required:e.target.checked})}/> Obrigatório</label>
    {definition.reportPanel==='SOIL_PRIMARY'&&parameter.alternativeUnit&&<>
     <label><input type="checkbox" checked={parameter.dualUnit??false} onChange={e=>editField(index,{dualUnit:e.target.checked})}/>
      Aprovar apresentação também em {parameter.alternativeUnit}</label>
     <label className="field">Casas decimais<input type="number" min={0} max={8} value={parameter.decimals??definition.decimals}
      onChange={e=>editField(index,{decimals:Number(e.target.value)})}/></label>
    </>}
    {definition.reportPanel&&<>
     <label className="field">Método sugerido<input value={parameter.method??''} onChange={e=>editField(index,{method:e.target.value})}/></label>
     <label className="field">Referência / VMP<input value={parameter.reference??''} onChange={e=>editField(index,{reference:e.target.value})}/></label>
     {definition.reportPanel==='TREATED_WATER'&&<label className="field">Grupo<select value={parameter.group??'PHYSICOCHEMICAL'} onChange={e=>editField(index,{group:e.target.value as BenchField['group']})}>
      <option value="PHYSICOCHEMICAL">Físico-químico</option><option value="BACTERIOLOGICAL">Bacteriológico</option>
     </select></label>}
     {parameter.group==='BACTERIOLOGICAL'&&<>
      <label className="field">Critério A<input maxLength={120} value={parameter.referenceA??''} onChange={e=>editField(index,{referenceA:e.target.value})}/></label>
      <label className="field">Critério B<input maxLength={120} value={parameter.referenceB??''} onChange={e=>editField(index,{referenceB:e.target.value})}/></label>
     </>}
    </>}
    <button className="button small" type="button" onClick={()=>setDefinition({...definition,parameters:definition.parameters?.filter((_,i)=>i!==index)})}>Remover parâmetro</button>
   </fieldset>)}
   {missingSoilParameters.length>0&&<button className="button small" type="button" onClick={()=>setDefinition({...definition,
    parameters:[...definition.parameters??[],...missingSoilParameters]})}>Incluir parâmetros do modelo Solo</button>}
   {definition.kind==='DIRECT'&&<button className="button small" type="button" onClick={()=>setDefinition({...definition,
    parameters:[...definition.parameters??[],{key:'p'+crypto.randomUUID().replaceAll('-',''),label:'',unit:'',required:true}]})}>Adicionar novo parâmetro</button>}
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
    <button className="button" type="submit" disabled={busy}>Salvar rascunho</button>
    <button className="button primary" type="submit" value="test" disabled={busy}>Salvar e testar</button>
   </div>
  </form></Modal>}
  {testMethod&&<Modal title={'Testar '+testMethod.definition.name+' · v'+testMethod.version} onClose={closeEditor}>
   <p>Use um caso conhecido. Informe as leituras, calcule e confira os valores com a sua referência.</p>
   <form onSubmit={async event=>{
    event.preventDefault()
    const reply=await send({action:'simulate',definition:testMethod.definition,readings},false) as {calculation:Calculation}|undefined
    setSimulation(reply?.calculation);setExpected({})
   }}>
    <h3>Leituras do caso conhecido</h3>
    <div className="form-grid">{testMethod.fields.map(field=><label key={field.key} className="field">
     {field.label}{field.unit?' · '+field.unit:''}{!field.required?' (opcional)':''}
     <input value={readings.cells[field.key]??''} aria-invalid={Boolean(simulation?.errors[field.key])}
      onChange={e=>{setSimulation(undefined);setReadings({...readings,cells:{...readings.cells,[field.key]:e.target.value}})}}/>
     {field.group==='BACTERIOLOGICAL'&&<small>Use Ausente, Presente ou um resultado quantitativo.</small>}
     {field.alternativeUnit&&<small>Para usar {field.alternativeUnit}, escreva a unidade após o valor.</small>}
     {simulation?.errors[field.key]&&<small className="error">{simulation.errors[field.key]}</small>}
    </label>)}
    {testMethod.definition.kind==='DIRECT'&&!testMethod.definition.reportPanel&&<label className="field">Data da leitura<input type="date" value={readings.date}
     onChange={e=>{setSimulation(undefined);setReadings({...readings,date:e.target.value})}}/></label>}
    </div>
    <button type="submit" className="button" disabled={busy}>Calcular simulação</button>
   </form>
   {simulation&&<section className="bench-test-output">
    <h3>Conferir o resultado do teste</h3>
    <p className="bench-test-help">Informe o valor esperado de cada parâmetro para este caso conhecido.</p>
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
    <button className="button" disabled={busy} onClick={closeEditor}>Voltar ao catálogo</button>
    <button className="button primary" disabled={busy||!matches||!simulation||simulation.blocked||!!simulation.missing.length||!!Object.keys(simulation.errors).length}
     onClick={async()=>{
      if(await send({action:'submit',id:testMethod.id,revision:testMethod.revision,readings,
       expected:Object.fromEntries(output.map(row=>[row.key,row.display]))}))setTestMethod(undefined)
     }}>Enviar para aprovação técnica</button>
   </div>
  </Modal>}
  {review?.evidence&&<Modal title={'Caso conhecido · '+review.definition.name+' · v'+review.version} onClose={closeEditor}>
   <p>{review.definition.reference} · {review.definition.criteria}</p>
   <BenchMemory data={review.evidence.calculation}/>
   {review.approvedAt&&<p>Aprovado em {new Date(review.approvedAt).toLocaleDateString('pt-BR')}.</p>}
   {error&&<p className="error" role="alert">{error}</p>}
   <div className="modal-actions">
    <button className="button" disabled={busy} onClick={closeEditor}>Voltar ao catálogo</button>
    {canManage&&review.stage==='REVIEW'&&<button className="button primary" disabled={busy}
     onClick={async()=>{if(await send({action:'approve',id:review.id,revision:review.revision}))setReview(undefined)}}>Aprovar versão</button>}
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
