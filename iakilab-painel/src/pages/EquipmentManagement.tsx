import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Badge, Heading, Modal, Panel, SearchBox, usePaths } from '../components/common'
import { EquipmentCatalog } from '../components/EquipmentCatalog'
import { EventDetails, EventForm, eventNames } from '../components/PreparationCatalog'
import { useAuth } from '../context/AuthContext'
import { preparationService, type DeviceEvent, type EventKind } from '../services/collection-preparation'
import { equipmentService, controlLabels, usageLabels, operationalLabels, metrologicalLabels,
 type Equipment } from '../services/equipment'
import { fieldDateTime } from '../services/field-operations'
import { stockDate } from '../services/inventory'
import './collection-routes.css'
import './laboratory-worklists.css'
import './inventory.css'

type Data = Awaited<ReturnType<ReturnType<typeof equipmentService>['read']>>
const message = (error: unknown) => error instanceof Error ? error.message : 'Não foi possível concluir a operação.'
const equipmentLabel = ({ state }: Equipment) => state.operational === 'UNAVAILABLE' && state.maintenanceReleasePending
 ? 'Aguardando liberação técnica' : state.operational === 'AVAILABLE' && state.blocking ? 'Uso bloqueado' : operationalLabels[state.operational]
const canRegisterRelease = ({state,active}: Equipment) => active&&(state.releaseEvidenceReady||state.functionalReleaseAllowed)
const indicators: [string, string, (device: Equipment) => boolean][] = [
 ['all','Equipamentos cadastrados',()=>true],
 ['available','Equipamentos disponíveis',d=>d.state.operational==='AVAILABLE'&&!d.state.blocking],
 ['due','Calibrações próximas do vencimento',d=>d.state.calibrationStatus==='DUE'],
 ['expired','Calibrações vencidas',d=>d.state.calibrationStatus==='EXPIRED'],
 ['pending','Verificações pendentes',d=>d.state.verificationPending],
 ['maintenance','Equipamentos em manutenção',d=>d.state.operational==='MAINTENANCE'],
 ['unavailable','Equipamentos indisponíveis',d=>d.state.operational==='UNAVAILABLE'],
]
const eventTabs = { CALIBRATION: 'Calibrações', VERIFICATION: 'Verificações', ADJUSTMENT: 'Ajustes', MAINTENANCE: 'Manutenções', DOCUMENT: 'Documentos', AUDIT: 'Histórico de alterações', RELEASE: 'Liberações' }
const managementEvents = ['CALIBRATION', 'VERIFICATION', 'ADJUSTMENT', 'MAINTENANCE'] as const
type Tab = 'data' | 'usage' | keyof typeof eventTabs
const by = (list: (string | undefined)[]) => [...new Set(list.filter((value): value is string => Boolean(value)))].sort()
const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('pt-BR')

function useEquipment(lab?: string, id?: string) {
 const api = useMemo(()=>equipmentService(lab),[lab])
 const [data, setData] = useState<Data>()
 const [error, setError] = useState('')
 const [version, setVersion] = useState(0)
 useEffect(()=>{
  let active = true
  setData(undefined); setError('')
  api.read(id).then(value=>{if(active)setData(value)}).catch(error=>{if(active)setError(message(error))})
  return ()=>{active=false}
 },[api,id,version])
 return { data, error, api, reload:()=>setVersion(value=>value+1) }
}

export function EquipmentList() {
 const { user } = useAuth()
 const { base } = usePaths()
 const path = base+'/equipment'
 const { data, error, api, reload } = useEquipment(user?.laboratoryId)
 const [catalogOpen, setCatalogOpen] = useState(false)
 const [query, setQuery] = useSearchParams()
 const [search, setSearch] = useState('')
 const [debounced, setDebounced] = useState('')
 const [filters, setFilters] = useState<Record<string,string>>({})
 const [page, setPage] = useState(1)
 const [order, setOrder] = useState<'code'|'name'|'due'>('code')
 const admin = user?.role==='ADMIN'
 const indicator = query.get('indicador')??'all'
 useEffect(()=>{const timer=window.setTimeout(()=>{setDebounced(search);setPage(1)},250);return()=>window.clearTimeout(timer)},[search])
 const rows = data?.devices??[]
 const visible = rows.filter(row=>{
  const profile = row.profile
  return (indicators.find(([id])=>id===indicator)?.[2](row)??true) &&
   [row.code,row.name,profile?.model,profile?.asset,row.serial].some(value=>value&&normalize(value).includes(normalize(debounced.trim()))) &&
   (!filters.category||profile?.category===filters.category) && (!filters.usage||(profile?.usage??'BOTH')===filters.usage) &&
   (!filters.parameter||row.parameters.some(value=>value.parameter===filters.parameter)) &&
   (!filters.status||row.state.operational===filters.status) && (!filters.calibration||row.state.calibrationStatus===filters.calibration) &&
   (!filters.responsible||profile?.responsible===filters.responsible)
 }).sort((a,b)=>order==='due'?(a.state.calibrationDue??'9999').localeCompare(b.state.calibrationDue??'9999'):a[order].localeCompare(b[order],'pt-BR',{numeric:true}))
 const filter = (key:string,label:string, options:Record<string,string>) => <label className="field">{label}
  <select value={filters[key]??''} onChange={event=>{setPage(1);setFilters({...filters,[key]:event.target.value})}}>
   <option value="">Todos</option>{Object.entries(options).map(([value,text])=><option key={value} value={value}>{text}</option>)}
  </select></label>
 const options = (values: string[]) => Object.fromEntries(values.map(value=>[value,value]))
 return <>
  <Heading title="Gestão de Equipamentos" description="Gerencie os equipamentos, controles metrológicos e condições de utilização do laboratório."
   action={admin&&<div className="stock-actions">
    <button className="button" onClick={()=>setCatalogOpen(true)}>Importar do catálogo</button>
    <Link className="button primary" to={path+'/new'}>+ Novo equipamento</Link>
   </div>}/>
  {admin && catalogOpen && <EquipmentCatalog key={user?.laboratoryId} api={api} path={path}
   close={()=>setCatalogOpen(false)} reload={reload}/>}
  {error&&<p className="error" role="alert">{error}</p>}
  {!data&&!error&&<p role="status">Carregando equipamentos…</p>}
  {data&&<>
   <div className="stock-alerts">{indicators.map(([id,label,matches])=><button key={id} className="stock-alert" type="button" aria-pressed={indicator===id}
    onClick={()=>{setQuery(id==='all'?{}:{indicador:id});setPage(1)}}><strong>{rows.filter(matches).length}</strong>{label}</button>)}</div>
   <Panel title="Equipamentos cadastrados">
    {!rows.length?<><p>Nenhum equipamento cadastrado. Cadastre os equipamentos do seu laboratório para iniciar o controle de calibrações, verificações, manutenções e rastreabilidade das análises.</p>
     {admin&&<Link className="button primary" to={path+'/new'}>Cadastrar primeiro equipamento</Link>}</> : <>
     <div className="laboratory-worklist-controls">
      <SearchBox value={search} onChange={setSearch} placeholder="Nome, código, modelo, patrimônio ou série"/>
      {filter('category','Categoria',options(data.categories))}{filter('usage','Utilização',usageLabels)}
      {filter('parameter','Parâmetro',options(by([...data.parameters,...rows.flatMap(row=>row.parameters.map(parameter=>parameter.parameter))])))}
      {filter('status','Situação operacional',operationalLabels)}
      {filter('calibration','Calibração',{EXPIRED:'Vencida',DUE:'Próxima do vencimento',MISSING:'Pendente',OK:'Regular',NA:'Não aplicável'})}
      {filter('responsible','Responsável',options(by(rows.map(row=>row.profile?.responsible))))}
      <label className="field">Ordenar por<select value={order} onChange={event=>{setOrder(event.target.value as typeof order);setPage(1)}}>
       <option value="code">Código</option><option value="name">Nome</option><option value="due">Próxima calibração</option>
      </select></label>
      <button className="button" onClick={()=>{setFilters({});setSearch('');setDebounced('');setQuery({});setPage(1)}}>Limpar filtros</button>
     </div>
     {!visible.length?<p>Nenhum equipamento para os filtros selecionados.</p>:<div className="table-wrap"><table>
      <thead><tr>{['Código','Equipamento','Categoria','Fabricante / modelo','Utilização','Parâmetros','Próxima calibração','Situação','Ações'].map(text=><th key={text}>{text}</th>)}</tr></thead>
      <tbody>{visible.slice((page-1)*20,page*20).map(row=><tr key={row.id}>
       <th scope="row"><Link to={path+'/'+row.id}>{row.code}</Link></th><td>{row.name}</td><td>{row.profile?.category??'—'}</td>
       <td>{[row.profile?.manufacturer,row.profile?.model].filter(Boolean).join(' / ')||'—'}</td>
       <td>{usageLabels[row.profile?.usage??'BOTH']}</td><td>{row.parameters.map(value=>value.parameter).join(', ')||'—'}</td>
       <td>{stockDate(row.state.calibrationDue)}</td><td><Badge tone={row.state.blocking?'aguardando_validacao':'teal'}>{equipmentLabel(row)}</Badge>
        {!(row.state.maintenanceReleasePending&&row.state.functionalReleaseAllowed)&&<div>{metrologicalLabels[row.state.metrological]}</div>}</td>
       <td>{row.state.maintenanceReleasePending&&data?.canRelease&&canRegisterRelease(row)&&
        <Link className="button primary small" to={path+'/'+row.id+'?tab=RELEASE&registrar=1'}>Liberar equipamento</Link>}
        <details><summary>Ações</summary><Link to={path+'/'+row.id}>Visualizar e consultar histórico</Link>
        {admin&&<div><Link to={path+'/'+row.id+'/edit'}>Editar cadastro</Link></div>}
        {managementEvents.map(kind=><div key={kind}><Link to={path+'/'+row.id+'?tab='+kind+'&registrar=1'}>{procedureLabel(kind)}</Link></div>)}</details></td>
      </tr>)}</tbody>
     </table></div>}
     {(page>1||visible.length>page*20)&&<div className="stock-actions">
      <button className="button" disabled={page<=1} onClick={()=>setPage(page-1)}>Anterior</button><span>Página {page}</span>
      <button className="button" disabled={visible.length<=page*20} onClick={()=>setPage(page+1)}>Próxima</button>
     </div>}
    </>}
   </Panel>
  </>}
 </>
}

const profileFields = {
 manufacturer:'Fabricante', model:'Modelo', asset:'Patrimônio', responsible:'Responsável', location:'Localização física',
 acquisition:'Data de aquisição', commissioned:'Entrada em operação', notes:'Observações',
} as const
const specifications = { range:'Faixa', unit:'Unidade', resolution:'Resolução', accuracy:'Exatidão', limits:'Limites de operação',
 environment:'Condições ambientais', method:'Método analítico', instructions:'Instruções de operação' }
const typeGroups = [
 ['Instrumentos de medição','pHmetro,Turbidímetro,Condutivímetro,Medidor multiparâmetro,Oxímetro,Termômetro'],
 ['Equipamentos analíticos','Colorímetro,Espectrofotômetro,Fotômetro de chama'],
 ['Equipamentos de pesagem','Balança analítica,Balança de precisão'], ['Equipamentos térmicos','Estufa,Mufla,Banho-maria,Autoclave'],
 ['Equipamentos de preparação','Centrífuga,Agitador magnético,Destilador,Deionizador'], ['Equipamentos volumétricos','Micropipeta,Bureta'],
 ['Equipamentos de conservação','Refrigerador,Freezer'],
]
const types = Object.fromEntries(typeGroups.flatMap(([category, names])=>names.split(',').map(name=>[name,category])))
const suggested: Record<string,string[]> = {
 pHmetro:['pH','Temperatura'], Turbidímetro:['Turbidez'], Condutivímetro:['Condutividade elétrica'], Oxímetro:['Oxigênio dissolvido'],
 'Medidor multiparâmetro':['pH','Temperatura','Condutividade elétrica','Oxigênio dissolvido'],
 Colorímetro:['Cloro residual livre','Cloro residual total'], Espectrofotômetro:['Cor aparente','Fósforo'],
 'Fotômetro de chama':['Potássio','Sódio'], 'Balança analítica':['Massa'], 'Balança de precisão':['Massa'],
 Termômetro:['Temperatura'], Estufa:['Temperatura'], Refrigerador:['Temperatura'],
}
export function EquipmentEditor() {
 const { id } = useParams()
 const { user } = useAuth()
 const { base } = usePaths()
 const path = base+'/equipment'
 const { data, error, api } = useEquipment(user?.laboratoryId,id)
 if(user?.role!=='ADMIN') return <p role="alert">Acesso não autorizado.</p>
 return <>
  <Link className="back-link" to={id?path+'/'+id:path}>Voltar aos equipamentos</Link>
  <Heading title={id?'Editar equipamento':'Novo equipamento'}/>
  {error?<p role="alert" className="error">{error}</p>:data?
   <EditorForm key={id??'new'} data={data} device={id?data.devices[0]:undefined} lab={user.laboratoryId} path={path}
    addCategory={async name=>{await api.category(name)}}/>:<p role="status">Carregando cadastro…</p>}
 </>
}

function EditorForm({data,device,lab,path,addCategory}:{data:Data;device?:Equipment;lab?:string;path:string;addCategory:(name:string)=>Promise<void>}) {
 const profile=device?.profile
 const navigate=useNavigate()
 const [category,setCategory]=useState(profile?.category??'')
 const [custom,setCustom]=useState('')
 const [categories,setCategories]=useState(data.categories)
 const [selected,setSelected]=useState(device?.parameters.map(row=>row.parameter)??[])
 const [enabled,setEnabled]=useState(() => Object.keys(profile?.controls??{}))
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const [suggestion,setSuggestion]=useState(false)
 async function save(event:FormEvent<HTMLFormElement>) {
  event.preventDefault()
  const form=new FormData(event.currentTarget)
  const text=(key:string)=>String(form.get(key)??'').trim()||undefined
  const read=(keys:string[],prefix='')=>Object.fromEntries(keys.map(key=>[key,text(prefix+key)]))
  setBusy(true);setError('')
  try {
   const updated=await preparationService.saveDevice({
    code:text('code'),name:text('name'),type:text('type'),serial:text('serial'),active:form.has('active'),parameters:selected,
    profile:{...read(Object.keys(profileFields)),category:category||undefined,usage:text('usage'),status:text('status'),
     specs:read(Object.keys(specifications),'spec.'),parameterSpecs:selected.map((parameter,index)=>({parameter,...read(Object.keys(specifications),'param.'+index+'.') })),
     controls:Object.fromEntries(enabled.map(key=>[key,{
      interval:text(key+'.interval')?Number(text(key+'.interval')):undefined,unit:text(key+'.interval')?text(key+'.unit'):undefined,
      initialLast:text(key+'.initialLast'),initialNext:text(key+'.initialNext'),warningDays:Number(text(key+'.warningDays')??30),
      criterion:text(key+'.criterion'),block:form.has(key+'.block'),
     }])),
    },
   },lab,device?.id) as {id:string}
   navigate(path+'/'+updated.id)
  } catch(error){setError(message(error))} finally{setBusy(false)}
 }
 return <Panel title="Cadastro"><form className="collection-form" onSubmit={save}>
  <fieldset disabled={busy} className="collection-form">
   <fieldset><legend>Identificação e classificação</legend><div className="collection-fields">
    <label className="field">Nome<input name="name" defaultValue={device?.name} required maxLength={500}/></label>
    <label className="field">Código interno<input name="code" defaultValue={device?.code} placeholder="Gerado ao salvar" maxLength={500}/></label>
    <label className="field">Tipo<input name="type" list="equipment-types" defaultValue={device?.type} required maxLength={500}
     onChange={event=>{const name=event.target.value;if(types[name]){setCategory(types[name]);setSelected(suggested[name]??[]);setSuggestion(true)}}}/>
     <datalist id="equipment-types">{Object.keys(types).map(name=><option key={name} value={name}/>)}</datalist></label>
    <label className="field">Categoria<select value={category} onChange={event=>setCategory(event.target.value)}>
     <option value="">Sem categoria</option>{by([...categories,category]).map(name=><option key={name}>{name}</option>)}
    </select></label>
    <label className="field">Nova categoria<input value={custom} onChange={event=>setCustom(event.target.value)} maxLength={500}/></label>
    <button type="button" className="button" disabled={!custom.trim()} onClick={async()=>{
     const name=custom.trim()
     try{await addCategory(name);setCategories(current=>by([...current,name]));setCategory(name);setCustom('')}catch(error){setError(message(error))}
    }}>Cadastrar categoria</button>
    <label className="field">Número de série<input name="serial" defaultValue={device?.serial} maxLength={500}/></label>
    {Object.entries(profileFields).map(([key,label])=><label className="field" key={key}>{label}
     <input name={key} type={['acquisition','commissioned'].includes(key)?'date':'text'} defaultValue={profile?.[key as keyof typeof profileFields]} maxLength={500}/>
    </label>)}
    <label className="field">Utilização<select name="usage" defaultValue={profile?.usage??'BOTH'}>
     {Object.entries(usageLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
    </select></label>
    <label className="field">Situação operacional<select name="status" defaultValue={profile?.status??'AVAILABLE'}>
     {(['AVAILABLE','MAINTENANCE','UNAVAILABLE'] as const).map(key=><option key={key} value={key}>{operationalLabels[key]}</option>)}
    </select></label>
    <label><input name="active" type="checkbox" defaultChecked={device?.active??true}/> Ativo</label>
   </div>{suggestion&&<p>Revise a categoria e os parâmetros sugeridos para este tipo.</p>}</fieldset>
   <details open><summary>Parâmetros analíticos</summary><div className="collection-fields">
    {by([...data.parameters,...selected]).map(parameter=><label key={parameter}><input type="checkbox" checked={selected.includes(parameter)}
     onChange={event=>setSelected(event.target.checked?[...selected,parameter]:selected.filter(row=>row!==parameter))}/> {parameter}</label>)}
   </div></details>
   <details><summary>Especificações técnicas</summary>
    <SpecFields prefix="spec." initial={profile?.specs}/>
    {selected.map((parameter,index)=><fieldset key={parameter}><legend>{parameter}</legend>
     <SpecFields prefix={'param.'+index+'.'} initial={profile?.parameterSpecs?.find(row=>row.parameter===parameter)}/>
    </fieldset>)}
   </details>
   <details open><summary>Controle metrológico</summary>{Object.entries(controlLabels).map(([key,label])=>{
    const initial=profile?.controls?.[key as keyof typeof controlLabels]
    return <fieldset key={key}><legend>{label}</legend>
     <label><input type="checkbox" checked={enabled.includes(key)} onChange={event=>setEnabled(event.target.checked?[...enabled,key]:enabled.filter(row=>row!==key))}/> Requer controle</label>
     {enabled.includes(key)&&<div className="collection-fields">
      <label className="field">Intervalo<input name={key+'.interval'} type="number" min={1} max={3650} defaultValue={initial?.interval}/></label>
      <label className="field">Unidade do intervalo<select name={key+'.unit'} defaultValue={initial?.unit??'DAYS'}>
       <option value="DAYS">Dias</option><option value="MONTHS">Meses</option>
      </select></label>
      <label className="field">Último procedimento na implantação<input type="date" name={key+'.initialLast'} defaultValue={initial?.initialLast}/></label>
      <label className="field">Próximo procedimento na implantação<input type="date" name={key+'.initialNext'} defaultValue={initial?.initialNext}/></label>
      <label className="field">Antecedência do aviso (dias)<input type="number" name={key+'.warningDays'} min={0} max={365} defaultValue={initial?.warningDays??30}/></label>
      <label className="field">Critérios de aceitação<input name={key+'.criterion'} defaultValue={initial?.criterion} maxLength={500}/></label>
      <label><input type="checkbox" name={key+'.block'} defaultChecked={initial?.block??false}/> Bloquear uso com pendência</label>
     </div>}
    </fieldset>
   })}</details>
  </fieldset>
  {error&&<p role="alert" className="error">{error}</p>}
  <button className="button primary" disabled={busy}>{busy?'Salvando…':'Salvar equipamento'}</button>
 </form></Panel>
}

function SpecFields({prefix,initial}:{prefix:string;initial?:Record<string,string>}) {
 return <div className="collection-fields">{Object.entries(specifications).map(([key,label])=><label className="field" key={key}>{label}
  <input name={prefix+key} defaultValue={initial?.[key]} maxLength={500}/>
 </label>)}</div>
}
const procedureLabel=(kind:EventKind)=>({
 CALIBRATION:'Registrar calibração',VERIFICATION:'Registrar verificação',ADJUSTMENT:'Registrar ajuste',MAINTENANCE:'Registrar manutenção',
 DOCUMENT:'Anexar documento',RELEASE:'Registrar liberação técnica',AUDIT:'Alterações cadastrais',
})[kind]

export function EquipmentDetail() {
 const { id }=useParams()
 const { user }=useAuth()
 const { base }=usePaths()
 const path=base+'/equipment'
 const { data,error,api,reload }=useEquipment(user?.laboratoryId,id)
 const [query,setQuery]=useSearchParams()
 const tab=(query.get('tab')??'data') as Tab
 const [editing,setEditing]=useState<DeviceEvent>()
 const [releaseOpen,setReleaseOpen]=useState(false)
 const [releasedId,setReleasedId]=useState<string>()
 const [failure,setFailure]=useState('')
 const [from,setFrom]=useState('')
 const [to,setTo]=useState('')
 const row=data?.devices[0]
 const validEvent=Object.hasOwn(eventTabs,tab)&&tab!=='AUDIT'
 const canRelease=Boolean(user&&data?.canRelease&&row&&canRegisterRelease(row))
 const canRegister=validEvent&&(tab!=='RELEASE'||canRelease)
 const maintenance=row?.events.find(event=>event.id===row.state.maintenanceEventId)
 function choose(value:Tab, register=false) {setEditing(undefined);setQuery({tab:value,...(register&&{registrar:'1'})})}
 function editProcedure(event:DeviceEvent) {setEditing(event);setQuery({tab:event.kind,registrar:'1'})}
 return <>
  <Link className="back-link" to={path}>Voltar aos equipamentos</Link>
  <Heading title={row?.name??'Equipamento'} description={row&&[row.code,row.profile?.manufacturer,row.profile?.model].filter(Boolean).join(' · ')}
   action={row&&user?.role==='ADMIN'&&<Link className="button" to={path+'/'+id+'/edit'}>Editar cadastro</Link>}/>
  {error&&<p role="alert" className="error">{error}</p>}
  {releasedId===id&&releasedId&&<p role="status" className="notice">{row?.state.blocking===false?
   'Liberação registrada. O equipamento está disponível.':row?
    'Liberação registrada. Consulte o status atual do equipamento para verificar as pendências de uso.':'Liberação registrada. Atualizando o status…'}</p>}
  {!row&&!error&&<p role="status">Carregando equipamento…</p>}
  {row&&<>
   <div className="stock-actions"><Badge tone={row.state.blocking?'aguardando_validacao':'teal'}>{equipmentLabel(row)}</Badge>
    {!(row.state.maintenanceReleasePending&&row.state.functionalReleaseAllowed)&&<span>{metrologicalLabels[row.state.metrological]}</span>}
    <span>Próxima calibração {stockDate(row.state.calibrationDue)}</span><span>Próxima manutenção {stockDate(row.state.maintenanceDue)}</span>
    {row.profile?.responsible&&<span>Responsável {row.profile.responsible}</span>}
   </div>
   {!query.has('registrar')&&maintenance&&row.state.maintenanceOpen&&row.state.operational==='MAINTENANCE'&&<div className="notice stock-actions">
    <p><strong>Manutenção em andamento.</strong> Registre a conclusão no procedimento já aberto.</p>
    <button className="button primary" onClick={()=>editProcedure(maintenance)}>Registrar conclusão</button>
   </div>}
   {!query.has('registrar')&&row.state.operational==='UNAVAILABLE'&&row.state.maintenanceReleasePending&&<div className="notice stock-actions">
    <p><strong>Manutenção concluída.</strong> {canRegisterRelease(row)?
     (canRelease?'Confirme as condições de uso e registre a liberação aqui.':'O responsável técnico autorizado precisa registrar a liberação.'):
     'Há uma pendência técnica. Registre a verificação ou a calibração aplicável para liberar o equipamento.'}</p>
    {canRegisterRelease(row)?canRelease&&<button className="button primary" onClick={()=>setReleaseOpen(true)}>Liberar equipamento</button>:
     <button className="button primary" onClick={()=>choose('VERIFICATION',true)}>Registrar verificação</button>}
   </div>}
   <div className="stock-actions" role="group" aria-label="Seções do equipamento">
    {Object.entries({data:'Dados cadastrais',...eventTabs,usage:'Histórico de utilização'}).map(([key,label])=><button key={key}
     type="button" aria-pressed={tab===key} className={tab===key?'button primary':'button'} onClick={()=>choose(key as Tab)}>{label}</button>)}
   </div>
   {tab==='data'&&<Panel title="Dados cadastrais"><dl>
    <dt>Tipo</dt><dd>{row.type}</dd><dt>Série</dt><dd>{row.serial??'—'}</dd><dt>Categoria</dt><dd>{row.profile?.category??'—'}</dd>
    <dt>Utilização</dt><dd>{usageLabels[row.profile?.usage??'BOTH']}</dd><dt>Parâmetros</dt><dd>{row.parameters.map(item=>item.parameter).join(', ')||'—'}</dd>
    {Object.entries(profileFields).map(([key,label])=><div key={key}><dt>{label}</dt><dd>{row.profile?.[key as keyof typeof profileFields]??'—'}</dd></div>)}
    {Object.entries(row.profile?.specs??{}).map(([key,value])=><div key={key}><dt>{specifications[key as keyof typeof specifications]}</dt><dd>{value}</dd></div>)}
   </dl>
    {user?.role==='ADMIN'&&row.active&&<button className="button" onClick={async()=>{
     if (!window.confirm('Inativar este equipamento?')) return
     setFailure('')
     try {await preparationService.saveDevice({code:row.code,name:row.name,type:row.type,serial:row.serial??undefined,active:false},user.laboratoryId,row.id);reload()}
     catch(error){setFailure(message(error))}
    }}>Inativar equipamento</button>}{failure&&<p className="error" role="alert">{failure}</p>}
   </Panel>}
   {tab==='usage'&&<Panel title="Histórico de utilização">
    {!row.allocations?.length&&!data?.historicalRoutes?.length&&<p>Nenhuma retirada registrada.</p>}
    {!!data?.historicalRoutes?.length&&<><h3>Despachos anteriores</h3><ul>{data.historicalRoutes.map(route=><li key={route.id}>
     <Link to={base+'/collection-routes/'+route.id}>{route.name??'Rota de coleta'}</Link> · {fieldDateTime(route.dispatchedAt)}
    </li>)}</ul></>}
    <h3>Resultados e medições vinculados</h3>
    <div className="stock-actions">
     <label className="field">De<input type="date" value={from} onChange={event=>setFrom(event.target.value)}/></label>
     <label className="field">Até<input type="date" value={to} onChange={event=>setTo(event.target.value)}/></label>
    </div>
    <UsageRecords deviceId={row.id} data={data} base={base} from={from} to={to}/>
    {row.allocations?.map(allocation=><details key={allocation.routeId} className="preparation-record"><summary>{allocation.route.name??'Rota de coleta'} · {fieldDateTime(allocation.deliveredAt)}</summary>
     <p>Entregue por {allocation.deliveredBy} · Retirado por {allocation.receivedBy}</p>
     <Link to={base+'/collection-routes/'+allocation.routeId}>Abrir rota de coleta</Link>
     <ul>{allocation.route.stops.map((stop,index)=><li key={index}>
      {stop.serviceOrderId&&<Link to={base+'/service-orders/'+stop.serviceOrderId}>OS {stop.orderNumber||'vinculada'}</Link>}
      {' '}{stop.sampleId&&<Link to={base+'/samples/'+stop.sampleId}>{stop.sampleCode||'Amostra'}</Link>}
     </li>)}</ul>
     {allocation.returnedAt?<p>Devolvido em {fieldDateTime(allocation.returnedAt)} por {allocation.returnedBy} · {allocation.returnCondition}</p>
      : <ReturnForm save={async(condition,damage)=>{await api.returnDevice(row.id,allocation.routeId,condition,damage);reload()}}/>}
    </details>)}
   </Panel>}
   {Object.hasOwn(eventTabs,tab)&&<Panel title={eventTabs[tab as keyof typeof eventTabs]}
    action={canRegister&&!query.has('registrar')&&<button className="button primary" onClick={()=>tab==='RELEASE'?setReleaseOpen(true):choose(tab,true)}>{procedureLabel(tab as EventKind)}</button>}>
    {canRegister&&tab!=='RELEASE'&&query.has('registrar')&&<>
     <button className="button" onClick={()=>choose(tab)}>Voltar ao histórico</button>
     <EventForm key={tab+(editing?.id??'new')} device={row} lab={user?.laboratoryId} fixedKind initialKind={tab as EventKind}
      original={editing} stockEnabled={data?.stockEnabled} saved={async()=>{choose(tab);reload()}}/>
    </>}
    {!row.events.some(event=>tab==='DOCUMENT'?event.hasEvidence:event.kind===tab)&&<p>{tab==='RELEASE'&&row.state.maintenanceReleasePending?
     'A manutenção foi concluída. A primeira liberação será registrada quando o responsável técnico confirmar o retorno ao uso.':
     'Nenhum registro nesta seção.'}</p>}
    {row.events.filter(event=>tab==='DOCUMENT'?event.hasEvidence:event.kind===tab).map(event=><details key={event.id} id={'evento-'+event.id} className="preparation-record">
     <summary>{eventNames[event.kind]} · {fieldDateTime(event.occurredAt)}{row.events.some(other=>other.supersedesId===event.id)&&' · Corrigido'}</summary>
     {event.kind==='AUDIT'?<><p>{event.record.author.name}</p><details><summary>Alterações registradas</summary>
      <pre style={{whiteSpace:'pre-wrap'}}>{JSON.stringify(event.record,null,2)}</pre></details></>:<EventDetails event={event} lab={user?.laboratoryId}/>}
     {managementEvents.some(kind=>kind===event.kind)&&!row.events.some(other=>other.supersedesId===event.id)&&<button className="button small"
      onClick={()=>editProcedure(event)}>Corrigir procedimento</button>}
    </details>)}
   </Panel>}
   {canRelease&&user&&(releaseOpen||tab==='RELEASE'&&query.has('registrar'))&&<QuickRelease key={row.id} device={row} lab={user.laboratoryId}
    responsible={user.name} close={()=>{setReleaseOpen(false);if(tab==='RELEASE')choose(tab)}}
    saved={()=>{setReleaseOpen(false);choose('RELEASE');setReleasedId(row.id);reload()}}/>}
  </>}
 </>
}

function QuickRelease({device,lab,responsible,close,saved}:{device:Equipment;lab?:string;responsible:string;close:()=>void;saved:()=>void}) {
 const [pending,setPending]=useState(false)
 const [error,setError]=useState('')
 const needsCheck=!device.state.releaseEvidenceReady
 const [{requestId,occurredAt}]=useState(()=>({requestId:crypto.randomUUID(),occurredAt:new Date().toISOString()}))
 return <Modal title="Confirmar liberação técnica" onClose={()=>{if(!pending)close()}}>
  <form className="collection-form" onSubmit={async event=>{
   event.preventDefault()
   if(pending)return
   const reason=String(new FormData(event.currentTarget).get('reason')??'').trim()
   if(!reason){setError('Informe a justificativa técnica.');return}
   setPending(true);setError('')
   try {
    await preparationService.event(device.id,{kind:'RELEASE',requestId,occurredAt,responsible,...(needsCheck&&{functionalCheck:true}),
     procedure:'Liberação técnica para retorno ao uso',reason,standards:[]},lab)
    saved()
   } catch(error) {setError(message(error));setPending(false)}
  }}>
   <p>{device.code} · {device.name}. A liberação será registrada no seu nome.</p>
   {needsCheck&&<label><input type="checkbox" required disabled={pending}/> Verifiquei o funcionamento após a manutenção e confirmo que o equipamento está apto para uso.</label>}
   <label className="field">{needsCheck?'O que foi conferido e qual foi o resultado?':'Justificativa técnica'}<textarea name="reason" rows={3} required maxLength={500} disabled={pending}/></label>
   {error&&<p role="alert" className="error">{error}</p>}
   <button className="button primary" disabled={pending}>{pending?'Registrando…':'Confirmar liberação'}</button>
  </form>
 </Modal>
}

function UsageRecords({deviceId,data,base,from,to}:{deviceId:string;data?:Data;base:string;from:string;to:string}) {
 const within=(at:string)=>(!from||at.slice(0,10)>=from)&&(!to||at.slice(0,10)<=to)
 const bench=data?.used?.flatMap(sample=>sample.analysisEquipment.filter(row=>row.id===deviceId&&within(row.at))
  .map((row,index)=>({ id:sample.id+':'+index,path:'/samples/'+sample.id+'#analise',title:sample.identification,
   parameter:row.parameter??'Bancada',at:row.at,status:row.state.metrological })))??[]
 const field=data?.fieldMeasurements?.filter(row=>within(row.measurement.measuredAt)).map((row,index)=>({
  id:row.id+':'+index,path:'/collection-routes/'+row.routeId,title:row.location,parameter:row.measurement.parameter,
  at:row.measurement.measuredAt,status:row.measurement.equipment.state.metrological,
 }))??[]
 return bench.length||field.length ? <ul>{[...bench,...field].map(row=><li key={row.id}>
  <Link to={base+row.path}>{row.title}</Link> · {row.parameter} · {fieldDateTime(row.at)} · {metrologicalLabels[row.status]}
 </li>)}</ul> : <p>Nenhum resultado ou medição no período.</p>
}

function ReturnForm({save}:{save:(condition:string,damage:boolean)=>Promise<void>}) {
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 return <form className="collection-form" onSubmit={async event=>{
  event.preventDefault()
  const form=new FormData(event.currentTarget)
  setBusy(true);setError('')
  try{await save(String(form.get('condition')??''),form.has('damage'))}
  catch(error){setError(message(error))}finally{setBusy(false)}
 }}>
  <label className="field">Condição na devolução<input name="condition" required maxLength={500}/></label>
  <label><input name="damage" type="checkbox"/> Avaria ou necessidade de manutenção</label>
  <button className="button" disabled={busy}>Registrar devolução</button>
  {error&&<p role="alert" className="error">{error}</p>}
 </form>
}

export function EquipmentAlerts({lab}:{lab?:string}) {
 const { base }=usePaths()
 const {data}=useEquipment(lab)
 const alerts=data?.devices.filter(row=>row.active&&(row.state.verificationPending||row.state.maintenancePending||row.state.maintenanceUpcoming||
  ['DUE','EXPIRED','FAILED'].includes(row.state.metrological)))??[]
 if(!alerts.length)return null
 return <Panel title="Alertas de equipamentos"><ul>{alerts.map(row=><li key={row.id}><Link to={base+'/equipment/'+row.id}>
  {row.code} · {row.name}</Link> · {metrologicalLabels[row.state.metrological]}
  {row.state.maintenancePending&&' · Manutenção pendente'}{row.state.maintenanceUpcoming&&' · Manutenção prevista para '+stockDate(row.state.maintenanceDue)}</li>)}</ul></Panel>
}
