import {SheetPicker} from '../components/SheetPicker'
import {ReportComposition} from "../components/ReportComposition"
import { benchService,type Projection } from '../services/bench'
import {useEffect,useRef,useState,type FormEvent} from 'react'
import {Link,useNavigate,useParams,useSearchParams} from 'react-router-dom'
import {ArrowRight,ArrowLeft,Plus,Trash2,LockKeyhole,Check,Eye,Droplets,Sprout,FileUp,FileText,CheckCircle2,Printer,RotateCcw,UploadCloud,ShieldCheck,ChevronRight} from 'lucide-react'
import {Heading,Panel,Badge,Notice,Modal,usePaths} from '../components/common'
import ReportPreview from '../components/ReportPreview'
import { StructuredPdfPreview } from '../components/StructuredPdfPreview'
import {validDocument} from '../services/validation'
import {useAuth} from '../context/AuthContext'
import {ApiError,SECURE_API_ENABLED} from '../services/api'
import {isCalculationResult,isLegacyBenchSummary,isSourceResult,loadOrderDraft,missingOrderReportFields,newOrderDraftRequestId,prepareApprovedSoilDraft,methodConflicts,prepareMethodDraft,refreshOrderDraft,type OrderReportKind} from '../services/order-report-draft'
import {reportsService} from '../services/reports'
import type {Report} from '../types/report'
import {validateLocalPdf} from '../services/pdf-import'
import {createStructuredDraft,newDraftId,newSoilSample,newWaterResult,soilCatalog,waterCatalog} from '../data/report-templates'
import type {AnalysisGroup,DraftResult,ReportKind,StructuredReportDraftDTO} from '../types/report-draft'
const titles={WATER:'Água e efluentes',SOIL:'Análise de solo',PDF_UPLOAD:'Enviar PDF para assinatura'}
const options=[{id:'WATER' as const,title:'Água e efluentes',icon:Droplets,description:'Ensaios físico-químicos e bacteriológicos, coleta e referências.',features:['Resultados com método e data do ensaio','Referência e unidade em campos separados','Prévia organizada do relatório'],label:'RELATÓRIO DE ENSAIO',color:'water'}, {id:'SOIL' as const,title:'Análise de solo',icon:Sprout,description:'Propriedade, cultura e resultados de uma ou mais amostras.',features:['Identificação por talhão e profundidade','Resultados lado a lado por amostra','Catálogo de parâmetros do modelo atual'],label:'ANÁLISES AMBIENTAIS E AGROPECUÁRIAS',color:'soil'}, {id:'PDF_UPLOAD' as const,title:'Enviar PDF para assinatura',icon:FileUp,description:'Continue com o documento do Office e confira o PDF antes do envio.',features:['Preserva o conteúdo e o layout do arquivo','Seleção e visualização local do PDF','Preparado para QR Code e assinatura A1'],label:'SEU FLUXO ATUAL, PRESERVADO',color:'upload'}]
export default function NewReport(){
 const [params]=useSearchParams()
 const {demo}=usePaths()
 const orderId=params.get('os')
 const matrix=params.get('matriz')
 const selected=params.get('amostras')
 if(!demo&&SECURE_API_ENABLED&&orderId&&selected&&(matrix==='WATER'||matrix==='SOIL'))
  return <OrderReportWizard key={JSON.stringify([orderId,matrix,selected,params.get('calculos')])} orderId={orderId} kind={matrix} selected={selected} useCalculations={params.get('calculos')==='1'}/>
 return <ReportCreationOptions/>
}

function OrderReportWizard({orderId,kind,selected,useCalculations}:{orderId:string;kind:OrderReportKind;selected:string;useCalculations:boolean}){
 const {base}=usePaths()
 const {user}=useAuth()
 const lab=user?.laboratoryId??''
 const sampleIds=selected.split(',')
 const [pending,warn]=useState('')
 const [requestId]=useState(newOrderDraftRequestId)
 const [draft,setDraft]=useState<StructuredReportDraftDTO>()
 const [error,setError]=useState('')
 const [attempt,setAttempt]=useState(0)
 useEffect(()=>{
  let active=true
  const ids=selected.split(',')
  loadOrderDraft(orderId,kind==='WATER'?ids.slice(0,1):ids,kind,lab,requestId,useCalculations)
   .then(async value=>{
     let message=''
     if(!useCalculations&&value.orderSource){
       try{
         const groups=await benchService(lab).projection(orderId,value.orderSource.sampleIds)
         if(groups.length)value=prepareMethodDraft(value,groups).draft
         else message='Nenhum ensaio vinculado à amostra.'
       }catch(e){message=e instanceof Error?e.message:'Confira a aprovação dos ensaios.'}
     }
     if(active){warn(message);setDraft(value)}
   })
   .catch(error=>{if(active)setError(error.message)})
  return()=>{active=false}
 },[kind,lab,orderId,selected,requestId,attempt,useCalculations])
 const remaining=kind==='WATER'?sampleIds.slice(1):[]
 const next=remaining.length
  ? base+'/reports/new?'+new URLSearchParams({os:orderId,matriz:kind,amostras:remaining.join(','),...(useCalculations&&{calculos:'1'})})
  : undefined
 return <>
  {pending&&<Notice tone="warning">{pending} <Link to={base+'/service-orders/'+orderId+'/calculations'}>Conferir bancada da OS</Link></Notice>}
  <Link className="button order-back-button"  to={base+'/service-orders/'+orderId+'#proxima-acao'}>
   <ArrowLeft size={17} aria-hidden="true"/>Voltar à ordem de serviço
  </Link>
  <Heading title={titles[kind]} description="Criar laudo a partir da OS"/>
  {error?<p role="alert" className="error">{error}{' '}<button className="text-button" onClick={()=>{setError('');setAttempt(value=>value+1)}}>Tentar novamente</button></p>
   :!draft?<p role="status">Carregando os dados da ordem e das amostras…</p>
    :<>{remaining.length>0&&<Notice>Ao salvar este rascunho, será aberto o formulário da próxima amostra de água selecionada.</Notice>}
      <StructuredWizard kind={kind} initial={draft} nextOrderSample={next}/></>}
 </>
}

function ReportCreationOptions(){const [kind,setKind]=useState<ReportKind|null>(null);const [change,setChange]=useState(false);const {base,demo}=usePaths();const canWrite=!demo&&SECURE_API_ENABLED;const [params]=useSearchParams();const orderId=canWrite?params.get('os'):null;return <><Link className={orderId?"button order-back-button":"back-link"} to={orderId?base+'/service-orders/'+orderId+'#proxima-acao':base+'/reports'}><ArrowLeft size={14}/>{orderId?'Voltar à ordem de serviço':'Voltar aos laudos'}</Link><Heading eyebrow="DO RECEBIMENTO À EMISSÃO" title={kind?titles[kind]:'Como você deseja criar o laudo?'} description={kind?'Preencha, confira e visualize antes da emissão.':'Escolha o modelo ideal para a sua análise ou importe um documento pronto.'} action={kind?<button className="button" onClick={()=>setChange(true)}><RotateCcw size={15}/>Trocar modelo</button>:canWrite?undefined:<Badge tone="demo">PRÉVIA · SEM ENVIO</Badge>}/>{!kind?<><div className="creation-options">{options.map(({id,title,icon:Icon,description,features,label,color})=><button className={'creation-card '+color} key={id} onClick={()=>setKind(id)}><span className="creation-icon"><Icon size={27} strokeWidth={1.5}/></span><span className="creation-label">{label}</span><strong>{title}</strong><p>{description}</p><ul>{features.map(feature=><li key={feature}><Check size={14}/>{feature}</li>)}</ul><span className="creation-cta">{id==='PDF_UPLOAD'?'Selecionar PDF':'Usar este modelo'}<ArrowRight size={17}/></span></button>)}</div><div className="creation-process"><div><ShieldCheck size={23}/><h3>O mesmo cuidado, do documento à assinatura.</h3><p>Os modelos usam a identidade do laboratório. A assinatura A1 e o código de verificação serão aplicados durante a emissão.</p></div><ol><li><span>01</span>Preencher ou importar</li><ChevronRight size={15}/><li><span>02</span>Conferir a prévia</li><ChevronRight size={15}/><li><span>03</span>Emitir e assinar</li></ol></div>{!canWrite&&<Notice>Os dados e arquivos da prévia ficam nesta aba.</Notice>}</>:kind==='PDF_UPLOAD'?<PdfImport/>:<StructuredWizard kind={kind}/ >}{change&&<Modal title="Trocar o modelo do laudo?" onClose={()=>setChange(false)}><p>Os dados preenchidos e o arquivo selecionado serão descartados desta aba. Nenhum registro foi salvo.</p><div className="modal-actions"><button className="button" onClick={()=>setChange(false)}>Continuar preenchendo</button><button className="button primary" onClick={()=>{setKind(null);setChange(false)}}>Trocar e descartar preenchimento</button></div></Modal>}</>}
export function EditReport() {
 const {id}=useParams()
 const {base,demo}=usePaths()
 const reportDestination=useNewReportDestination()
 const {user}=useAuth()
 const laboratoryId=user?.laboratoryId||''
 const [loaded,setLoaded]=useState<{id:string;laboratoryId:string;report?:Report;error?:string}>()
 useEffect(()=>{
  if(demo||!id)return
  let active=true
  reportsService.byId(id,laboratoryId)
   .then(report=>{if(active)setLoaded({id,laboratoryId,report})})
   .catch(error=>{if(active)setLoaded({id,laboratoryId,error:error.message})})
  return()=>{active=false}
 },[id,laboratoryId,demo])
 if(demo||!id)return <Link to={base+'/reports'}>Voltar aos laudos</Link>
 if(loaded?.id!==id||loaded.laboratoryId!==laboratoryId)return <p role="status">Carregando rascunho…</p>
 if(loaded.error)return <p role="alert">{loaded.error}</p>
 const report=loaded.report
 const kind=report?.reportKind
 if(report?.status!=='RASCUNHO'||!report.revision||!report.draftData||(kind!=='WATER'&&kind!=='SOIL')){
  return <Notice>Este laudo está indisponível para edição estruturada.</Notice>
 }
 const data={...createStructuredDraft(kind),...report.draftData,reportKind:kind}
 return <><Link className="back-link" to={reportDestination(id)}>Voltar ao laudo</Link>
  <Heading title="Editar rascunho" description="Atualize os dados do laudo."/>
  <StructuredWizard key={laboratoryId+':'+id} kind={kind} initial={data} current={{id,revision:report.revision}}/>
 </>
}

function useNewReportDestination() {
 const [params]=useSearchParams()
 const {base,demo}=usePaths()
 const orderId=demo?null:params.get('os')
 return (id:string)=>base+'/reports/'+id+(orderId?'?'+new URLSearchParams({os:orderId}):'')
}

function StructuredWizard({kind,initial,current,nextOrderSample}:{kind:'WATER'|'SOIL';initial?:StructuredReportDraftDTO;current?:{id:string;revision:number};nextOrderSample?:string}){const [step,setStep]=useState(0);const [data,setData]=useState(()=>{
 const draft=initial??createStructuredDraft(kind)
 return kind==='WATER'?{...draft,waterResults:draft.waterResults.filter(row=>!isLegacyBenchSummary(row))}:draft
});const [preview,setPreview]=useState(false);const [error,setError]=useState('');const [removeSample,setRemoveSample]=useState<string|null>(null);const [ack,setAck]=useState(false);const {demo,base}=usePaths();const {user}=useAuth();const navigate=useNavigate()
 const canWrite=!demo&&SECURE_API_ENABLED&&!!user
 const saving=useRef(false)
 const [pending,setPending]=useState(false)
 const [conflict,setConflict]=useState(false)
 const pdfInput=useRef<HTMLInputElement>(null)
 const [importing,setImporting]=useState(false)
 const [importError,setImportError]=useState('')
 const [imported,setImported]=useState(false)
 const [importReview,setImportReview]=useState<StructuredReportDraftDTO|null>(null)
 const dirty=useRef(false)
 const source=data.orderSource
 const methodSamples=new Set(Object.values(source?.assays??{}).map(pin=>pin.sampleId))
 const sourcePending=source?.sampleIds.filter(id=>!source.bench[id]?.trim()&&!source.calculations?.[id]&&!methodSamples.has(id)).length??0
 const sourceMissing=source?missingOrderReportFields(data):[]
 const [refreshing,setRefreshing]=useState(false)
 const [soilReview,setSoilReview]=useState<ReturnType<typeof prepareApprovedSoilDraft>>()

 const [conflicts,setConflicts]=useState<Projection[]>()
 const [choices,setChoices]=useState<Record<string,string>>({})
 async function applyMethodResults(){
  if(!source||refreshing||pending)return
  setRefreshing(true);setError('')
  try {
   const groups=await benchService(user?.laboratoryId).projection(source.orderId,source.sampleIds)
   if(groups.every(g=>g.approved)&&methodConflicts(groups).length){
    setChoices({});setConflicts(groups)
   }else setSoilReview(prepareMethodDraft(data,groups))
  }catch(error){setError(error instanceof Error?error.message:'Falha ao consultar fichas aprovadas.')}
  finally{setRefreshing(false)}
 }

 async function refreshFromOrder(applySoil=false){
  if(!source||refreshing||pending)return
  setRefreshing(true)
  setError('')
  try {
   const fresh=await loadOrderDraft(source.orderId,source.sampleIds,kind,user?.laboratoryId??'',source.requestId,applySoil||Boolean(source.calculations))
   if(kind==='SOIL'&&fresh.orderSource?.calculations){
    setSoilReview(prepareApprovedSoilDraft(data,fresh))
    return
   }
   setData(current=>refreshOrderDraft(current,fresh))
   dirty.current=true
   setAck(false)
  } catch(error) {
   setError(error instanceof Error?error.message:'Não foi possível atualizar os dados da origem.')
  } finally {setRefreshing(false)}
 }


 function applyPdf(draft:StructuredReportDraftDTO){
  setData(draft)
  setStep(0)
  setAck(false)
  setError('')
  setImported(true)
  setImportReview(null)
  dirty.current=true
 }

 async function importFields(file:File){
  setImporting(true)
  setImportError('')
  try{
   const {readStructuredPdf}=await import('../services/structured-pdf')
   const draft=await readStructuredPdf(file,kind)
   if(dirty.current)setImportReview(draft)
   else applyPdf(draft)
  }catch(error){
   setImportError(error instanceof Error?error.message:'Não foi possível preencher os campos a partir do PDF.')
  }finally{
   setImporting(false)
  }
 }

 const reportDestination=useNewReportDestination()
 async function save(){
  if(!canWrite||saving.current||conflict||refreshing)return
  if(!data.identification.trim()||!data.customerName?.trim()){
   setStep(0)
   setError('Informe a identificação do laudo e o nome do cliente para salvar.')
   return
  }
  saving.current=true
  setPending(true)
  setError('')
  try{
   const report=await reportsService.saveDraft(data,user.laboratoryId||'',current)
   navigate(nextOrderSample??reportDestination(report.id),{replace:true,state:{feedback:'Rascunho salvo.'}})
  }catch(error){
   setConflict(!!current&&error instanceof ApiError&&error.status===409)
   setError(error instanceof Error?error.message:'Não foi possível salvar o rascunho.')
  }finally{saving.current=false;setPending(false)}
 }
 const stages=['Cliente',kind==='SOIL'?'Propriedade e amostras':'Amostra e coleta','Resultados','Revisão'];const inputRef=useRef<HTMLDivElement>(null);useEffect(()=>{inputRef.current?.scrollIntoView({block:'start',behavior:'smooth'})},[step]);const update=<K extends keyof StructuredReportDraftDTO>(key:K,value:StructuredReportDraftDTO[K])=>{dirty.current=true;setAck(false);setData(current=>({...current,[key]:value}))};function field(key:keyof StructuredReportDraftDTO,label:string,type='text',required=false,placeholder=''){return <label className="field" key={key}>{label}{required&&<span className="required"> *</span>}<input type={type} required={required&&(!source||key==='identification'||key==='customerName')} placeholder={placeholder} value={String(data[key]||'')} onChange={e=>update(key,e.target.value)}/></label>}
 function next(e:FormEvent){e.preventDefault();setError('');if(step===0&&data.document&&!validDocument(data.document)){setError('Confira o CPF / CNPJ informado. Os dígitos verificadores não são válidos.');return}if(step===1){if(data.entryDate&&data.collectionDate&&data.collectionDate>data.entryDate){setError('A coleta não pode ser posterior ao recebimento da amostra.');return}if(kind==='SOIL'&&data.soilSamples.some(sample=>!sample.analyticalCode.trim()||!sample.identification.trim())){setError('Informe o código analítico e a identificação de cada amostra.');return}if(kind==='SOIL'&&new Set(data.soilSamples.map(s=>s.analyticalCode.trim().toLowerCase())).size!==data.soilSamples.length){setError('Cada amostra deve ter um código analítico diferente.');return}for(const [value,min,max,name] of [[data.latitude,-90,90,'latitude'],[data.longitude,-180,180,'longitude']] as const){if(value&&(!Number.isFinite(Number(value.replace(',','.')))||Number(value.replace(',','.'))<min||Number(value.replace(',','.'))>max)){setError(`Confira a ${name}: use um valor entre ${min} e ${max}.`);return}}}if(step===2){if(!source&&kind==='WATER'&&!data.waterResults.some(r=>r.result.trim())){setError('Preencha ao menos um resultado para revisar o laudo.');return}if(kind==='WATER'&&data.waterResults.some(r=>r.assayDate&&data.entryDate&&r.assayDate<data.entryDate)){setError('A data do ensaio não pode ser anterior ao recebimento da amostra.');return}if(!source&&kind==='SOIL'&&data.soilSamples.some(s=>!Object.values(s.results).some(value=>value.trim()))){setError('Preencha ao menos um resultado para cada amostra.');return}}setStep(s=>Math.min(3,s+1))}
 function example(){dirty.current=true;setImported(false);const example=createStructuredDraft(kind);Object.assign(example,{customerName:'Cliente de demonstração',municipality:'Município de exemplo',identification:kind==='WATER'?'DEMO-AGUA-001':'DEMO-SOLO-001',requester:'Solicitante de exemplo',property:'Propriedade de demonstração',crop:'Cultura de exemplo',entryDate:'2026-10-29',collectionDate:'2026-10-28',collectionTime:'09:30',arrivalTime:'10:00',sampleOrigin:'Ponto de demonstração',sampleType:kind==='WATER'?'Água bruta superficial':'Solo',sampleMunicipality:'Município de exemplo',collectionAgent:'Coletor de demonstração',rainCondition:'Não',technicianName:'Responsável técnico de exemplo',technicianRegistration:'Registro a informar',notes:'Dados fictícios apenas para explorar o modelo. Sem validade técnica.'});example.waterResults=example.waterResults.map((r,i)=>({...r,result:['0,8','3,0','7,2'][i],assayDate:'2026-10-29'}));if(kind==='SOIL'){example.soilSamples=[{...newSoilSample(),analyticalCode:'DEMO-01',identification:'Talhão 01',depth:'0–20 cm',results:{'soil-0':'6,00','soil-1':'11,18'}},{...newSoilSample(),analyticalCode:'DEMO-02',identification:'Talhão 02',depth:'20–40 cm',results:{'soil-0':'5,80','soil-1':'10,50'}}]}setData(example);setAck(false);setError('')}
 const updateSample=(id:string,key:string,value:string)=>update('soilSamples',data.soilSamples.map(s=>s.id===id?{...s,[key]:value}:s));
 return <>{!canWrite&&<Notice tone="warning">Preenchimento e prévia disponíveis nesta aba.</Notice>}{data.sheet&&<Notice>Ficha de origem · {data.sheet.name} · v{data.sheet.version}</Notice>}
 {!source&&canWrite&&step===0&&user?.laboratoryId&&<SheetPicker key={kind+user.laboratoryId} lab={user.laboratoryId} data={data} apply={next=>{dirty.current=true;setAck(false);setData(next)}}/>}
 <div className="model-context"><span className={'model-chip '+(kind==='WATER'?'water':'soil')}>{kind==='WATER'?<Droplets size={17}/>:<Sprout size={17}/>}Modelo {kind==='WATER'?'água / efluentes':'solo'} <Badge>LabMoura</Badge></span>{!source&&<ReportComposition key={JSON.stringify([kind,user?.laboratoryId])} soil={kind==="SOIL"} lab={canWrite?user?.laboratoryId:undefined} rows={kind==="SOIL"?data.soilParameters:data.waterResults} samples={data.soilSamples} append={(lines,changes)=>kind==="SOIL"?update("soilParameters",[...data.soilParameters.map(row=>changes.get(row.id)??row),...lines]):update("waterResults",[...data.waterResults.map(row=>({...row,...changes.get(row.id)})),...lines.map(newWaterResult)])}/>}{!current&&!source&&<><button type="button" className="button" disabled={pending||importing} onClick={()=>pdfInput.current?.click()}><FileUp size={16}/>{importing?'Lendo PDF…':'Pré-preencher com PDF'}</button><input ref={pdfInput} type="file" accept=".pdf,application/pdf" hidden onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void importFields(file)}}/></>}{demo&&step===0&&<button className="text-button" disabled={importing} onClick={example}>Preencher exemplo fictício</button>}</div>{source&&<Panel title={'Dados da OS '+data.orderReference}
 subtitle="Cliente, amostra e ficha de campo vêm do IAkiLab. Atualize o rascunho após alterar os dados de origem.">
 {source.calculations&&<Notice>Resultados protegidos das fichas aprovadas. {source.sampleIds.map(id=>
  (kind==='WATER'?data.sampleCode:data.soilSamples.find(sample=>sample.id===id)?.analyticalCode)+' · ficha v'+source.calculations?.[id]).join(' | ')}.</Notice>}
 <div className="preview-toolbar">
  <button className="button" type="button" disabled={refreshing||pending} onClick={()=>void refreshFromOrder()}>
   {refreshing?'Atualizando…':'Atualizar da origem'}
  </button>
  <button className="button primary" type="button" disabled={refreshing||pending} onClick={()=>void applyMethodResults()}>
   Aplicar ensaios aprovados
  </button>
  {kind==='SOIL'&&<button className="button" type="button" disabled={refreshing||pending}
   onClick={()=>void refreshFromOrder(true)}>Aplicar ao rascunho de solo</button>}
  {source.sampleIds.map(id=><Link key={id} className="button" target="_blank" rel="noopener"
   to={base+'/service-orders/'+source.orderId+'/calculations?'+new URLSearchParams({amostra:id,matriz:kind})}>
   Abrir bancada · {kind==='WATER'?data.sampleCode:data.soilSamples.find(sample=>sample.id===id)?.analyticalCode}
  </Link>)}
 </div>
 {kind==='SOIL'&&source.soilAnalysisRequired&&!source.calculations&&!source.sampleIds.every(id=>methodSamples.has(id))&&
  <Notice tone="warning">Aplique as fichas aprovadas de todas as amostras antes de enviar o laudo à revisão.</Notice>}
 {conflicts&&<Modal title="Escolher origens concorrentes" onClose={()=>setConflicts(undefined)}>
  {methodConflicts(conflicts).map(([key,options])=><label className="field" key={key}>{options[0].sample} · {options[0].parameter}
   <select value={choices[key]??''} onChange={e=>setChoices({...choices,[key]:e.target.value})}>
    <option value="">Selecione uma ficha aprovada</option>
    {options.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}
   </select>
  </label>)}
  <button className="button primary" disabled={methodConflicts(conflicts).some(([key])=>!choices[key])} onClick={()=>{
   try{setSoilReview(prepareMethodDraft(data,conflicts,choices))}
   catch(e){setError(e instanceof Error?e.message:'Confira as origens.')}
   setConflicts(undefined)
  }}>Conferir alterações</button>
 </Modal>}
 {soilReview&&<Modal title="Relatório de ensaio · conferir resultados do rascunho" onClose={()=>setSoilReview(undefined)}>
  {[...new Set(soilReview.differences.map(row=>row.sample))].map(sample=>{
   const rows=soilReview.differences.filter(row=>row.sample===sample)
   return <details key={sample}><summary>{sample} · {rows.length} linhas para conferência</summary>
    {rows.map((row,i)=><p key={i}>{row.parameter} · {row.value} {row.unit} · {row.method} · {row.assayDate} · {row.reference}</p>)}
   </details>
  })}
  <p>Confira os valores por código analítico. Depois de aplicar, salve o rascunho para gravar o vínculo com as fichas aprovadas.</p>
  {soilReview.differences.length?<div className="table-wrap"><table>
   <thead><tr><th>Amostra</th><th>Parâmetro</th><th>Anterior</th><th>Aprovado</th><th>Unidade</th><th>Data, método, origem e referência</th></tr></thead>
   <tbody>{soilReview.differences.map((row,index)=><tr key={row.sample+':'+row.parameter+':'+index}>
    <th scope="row">{row.sample}</th><td>{row.parameter}</td><td>{row.previous||'—'}</td><td>{row.value}<small className="cell-sub">{row.previous?'Substituir valor':'Novo resultado'}</small></td><td>{row.unit||'—'}</td><td>{[row.assayDate,row.method,
     row.origin&&({FIELD:'Campo',WORKSHEET:'Planilha',INSTRUMENT:'Instrumento',BENCH:'Bancada'}[row.origin]),
     row.reference||'Referência não configurada'].filter(Boolean).join(' · ')}</td>
   </tr>)}</tbody>
  </table></div>:<p>Os valores coincidem. A aplicação atualiza o vínculo com as versões aprovadas.</p>}
  <div className="modal-actions">
   <button className="button" onClick={()=>setSoilReview(undefined)}>Cancelar</button>
   <button className="button primary" onClick={()=>{
    setData(soilReview.draft);setSoilReview(undefined);setAck(false);dirty.current=true
   }}>Aplicar resultados</button>
  </div>
 </Modal>}
 {sourcePending>0&&<Notice tone="warning">{sourcePending} amostra(s) com resultado de bancada pendente.</Notice>}
 </Panel>}{importError&&<div className="error" role="alert">{importError}</div>}{imported&&<div role="status"><Notice>Campos preenchidos a partir do PDF. Confira os dados e complete o que estiver faltando antes de salvar.</Notice></div>}{importReview&&<Modal title="Substituir os dados deste formulário?" onClose={()=>setImportReview(null)}><p>O preenchimento atual será substituído pelos dados do PDF selecionado.</p><div className="modal-actions"><button className="button" onClick={()=>setImportReview(null)}>Cancelar</button><button className="button primary" onClick={()=>applyPdf(importReview)}>Substituir dados</button></div></Modal>}<div ref={inputRef} className="form-stages">{stages.map((name,i)=><div className={i===step?'current':i<step?'done':''} key={name}><span>{i<step?<Check size={16}/>:i+1}</span><div><small>ETAPA {i+1}</small><strong>{name}</strong></div></div>)}</div><Panel title={`${step+1}. ${stages[step]}`} subtitle={['Identifique o documento e o cliente solicitante.',kind==='SOIL'?'Registre a propriedade e identifique cada amostra.':'Detalhe a origem da amostra e as condições de recebimento.','Preencha os resultados mantendo unidades, referências e métodos separados.','Confira os dados e o modelo do documento antes da futura emissão.'][step]}><form className="report-form" onSubmit={next}><fieldset disabled={pending||importing||refreshing} style={{border:0,margin:0,padding:0,minWidth:0}}> {step===0&&<div className="form-grid">{field('identification',source&&kind==='WATER'?'Número do Relatório de Ensaio':'Número / identificação do laudo','text',true,source&&kind==='WATER'?'Ex.: 796/2026':'Mantenha a numeração usada pelo laboratório')}{field('customerName','Nome ou razão social','text',true)}{field('document','CPF / CNPJ','text',false,'Opcional nesta prévia')}{field('requester','Solicitante')}{field('phone','Telefone','tel')}{field('email','E-mail','email')}{field('address','Endereço completo')}{field('municipality','Município / UF','text',true)}</div>}{step===1&&<><div className="form-grid">{kind==='SOIL'?<>{field('property','Nome da propriedade','text',true)}{field('crop','Cultura')}{field('entryDate','Chegada das amostras','date',true)}{field('resultSentDate','Envio dos resultados','date')}</>:<>{source&&<><label className="field">Código interno da amostra<input readOnly value={data.sampleCode??''}/></label>
 <label className="field">Identificação original<input readOnly value={data.sampleOriginalIdentification??''} placeholder="Não informada"/></label></>}
 {field('sampleType','Identificação / tipo da amostra','text',true,'Ex.: Água bruta superficial')}{field('sampleOrigin','Local / origem da amostra','text',true)}{field('sampleLocality','Localidade da coleta')}{field('sampleMunicipality','Município da coleta / UF')}{field('latitude','Latitude','text',false,'Graus decimais, ex.: -12,345')}{field('longitude','Longitude','text',false,'Graus decimais, ex.: -47,123')}{field('collectionDate','Data da coleta','date',true)}{field('collectionTime','Hora da coleta','time',!imported)}{field('entryDate','Data do recebimento','date',true)}{field('arrivalTime','Hora do recebimento','time')}{field('collectionAgent','Responsável pela coleta','text',true)}<label className="field">Chuva durante a coleta<select value={data.rainCondition} onChange={e=>update('rainCondition',e.target.value)}><option value="">Não informado</option><option>Sim</option><option>Não</option></select></label>{field('normativeReference','Referências e critérios de comparação','text',false,'Informada e conferida pelo responsável técnico')}{field('classification','Enquadramento / classe')}</>}</div>{kind==='SOIL'&&<div className="sample-editor"><div className="subsection-heading"><div><h3>Amostras deste laudo</h3><p>Identificação individual; a prévia organiza até três amostras por grupo.</p></div>{!source&&<button type="button" className="button" onClick={()=>update('soilSamples',[...data.soilSamples,newSoilSample()])}><Plus size={15}/>Adicionar amostra</button>}</div>{data.soilSamples.map((sample,i)=><div className="sample-editor-row" key={sample.id}><span className="sample-number">{String(i+1).padStart(2,'0')}</span><label className="field">Código analítico *<input required readOnly={!!source} value={sample.analyticalCode} onChange={e=>updateSample(sample.id,'analyticalCode',e.target.value)}/></label><label className="field">Talhão / identificação *<input required value={sample.identification} onChange={e=>updateSample(sample.id,'identification',e.target.value)}/></label>{source&&<><label className="field">Identificação original<input readOnly value={sample.originalIdentification??''} placeholder="Não informada"/></label>
 <label className="field">Propriedade da amostra<input value={sample.property??''} onChange={e=>updateSample(sample.id,'property',e.target.value)}/></label></>}
 <label className="field">Profundidade<input placeholder="Ex.: 0–20 cm" value={sample.depth} onChange={e=>updateSample(sample.id,'depth',e.target.value)}/></label><button className="icon-button danger" type="button" disabled={!!source||data.soilSamples.length===1} aria-label={'Remover amostra '+(i+1)} onClick={()=>setRemoveSample(sample.id)}><Trash2 size={16}/></button></div>)}</div>}</>}{step===2&&<>{source&&kind==='WATER'&&<FieldResults rows={data.fieldResults??[]}/>}
 {source&&<h3>Resultados de bancada</h3>}{source&&<ReportComposition key={JSON.stringify([kind,user?.laboratoryId])} soil={kind==="SOIL"} lab={canWrite?user?.laboratoryId:undefined} rows={kind==="SOIL"?data.soilParameters:data.waterResults} samples={data.soilSamples} append={(lines,changes)=>kind==="SOIL"?update("soilParameters",[...data.soilParameters.map(row=>changes.get(row.id)??row),...lines]):update("waterResults",[...data.waterResults.map(row=>({...row,...changes.get(row.id)})),...lines.map(newWaterResult)])}/>}{kind==='WATER'?<WaterResults rows={data.waterResults} onChange={rows=>update('waterResults',rows)}/>:<SoilResults data={data} update={update}/>}<div className="form-grid technical-fields">{field('technicianName','Responsável técnico')}{field('technicianRegistration','Registro profissional')}{field('issuedDate','Data prevista de emissão','date')}<label className="field">Metodologia aplicada<textarea rows={3} value={data.methodology} onChange={e=>update('methodology',e.target.value)} placeholder="Descreva os métodos efetivamente utilizados."/></label><label className="field">Recomendações / interpretação<textarea rows={3} value={data.recommendations} onChange={e=>update('recommendations',e.target.value)}/></label><label className="field">Observações e condições de descarte<textarea rows={3} value={data.notes} onChange={e=>update('notes',e.target.value)}/></label></div></>}{step===3&&<div className="structured-review">
 {sourceMissing.length>0&&<Notice tone="warning">Campos pendentes para revisão: {sourceMissing.join(' · ')}.</Notice>}
 {data.receiptRemarks&&<Notice tone="warning">Ressalvas de recebimento: {data.receiptRemarks}</Notice>}<div className="review-overview"><span className="creation-icon"><CheckCircle2 size={25}/></span><div><h3>Seu laudo está pronto para conferência.</h3><p>A prévia usa os dados desta aba. Campos sem preenchimento aparecem como “Não informado” ou “—”.</p></div><button className="button primary" type="button" onClick={()=>setPreview(true)}><Eye size={16}/>Visualizar modelo</button></div><div className="review-facts">{[['Documento',data.identification],['Cliente',data.customerName],['Modelo',titles[kind]],['Amostras',kind==='SOIL'?String(data.soilSamples.length):'1'],['Resultados preenchidos',String(kind==='SOIL'?data.soilSamples.reduce((count,s)=>count+Object.values(s.results).filter(v=>v.trim()).length,0):data.waterResults.filter(r=>r.result.trim()).length)],['Responsável técnico',data.technicianName||'Não informado']].map(([name,value])=><div key={name}><small>{name}</small><strong>{value}</strong></div>)}</div><Notice>Os modelos são baseados nos laudos atuais. Métodos, unidades, referências e paginação devem passar por conferência técnica antes da emissão real.</Notice><label className="review-ack"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/>Conferi os dados desta prévia. Entendo que o documento ainda não foi emitido ou assinado.</label><div className="emission-pipeline"><span><Check size={14}/>Preenchimento</span><ArrowRight size={13}/><span><Eye size={14}/>Revisão</span><ArrowRight size={13}/><span><LockKeyhole size={14}/>QR Code + assinatura A1</span></div></div>}{error&&<div className="error" role="alert">{error}</div>}{conflict&&current&&<Link to={base+'/reports/'+current.id}>Voltar ao laudo para conferir a revisão atual</Link>}<div className="form-footer"><button type="button" className="button" disabled={step===0} onClick={()=>{setStep(s=>s-1);setError('')}}><ArrowLeft size={16}/>Voltar</button><span>Etapa {step+1} de 4</span>{step<3?<div>{canWrite&&<button className="button" type="button" disabled={pending||conflict} onClick={()=>void save()}>{pending?'Salvando…':nextOrderSample?'Salvar e abrir próxima amostra':'Salvar rascunho'}</button>}<button className="button primary" type="submit">Continuar<ArrowRight size={16}/></button></div>:<div><button type="button" className="button" onClick={()=>setPreview(true)}><Eye size={16}/>Visualizar prévia</button><button className="button primary" type="button" disabled={!canWrite||pending||conflict} onClick={()=>void save()}>{pending?'Salvando…':nextOrderSample?'Salvar e abrir próxima amostra':'Salvar rascunho'}</button></div>}</div></fieldset></form></Panel>{preview&&<Modal title="Prévia do modelo · sem emissão" onClose={()=>setPreview(false)}>{demo?<><div className="preview-toolbar"><button className="button" onClick={()=>window.print()}><Printer size={15}/>Imprimir prévia</button></div><ReportPreview draft={data}/></>:<StructuredPdfPreview draft={data} laboratoryId={user?.laboratoryId||''}/>}</Modal>}{removeSample&&<Modal title="Remover esta amostra?" onClose={()=>setRemoveSample(null)}><p>A identificação e os resultados desta amostra serão descartados do preenchimento atual.</p><div className="modal-actions"><button className="button" onClick={()=>setRemoveSample(null)}>Cancelar</button><button className="button primary" onClick={()=>{update('soilSamples',data.soilSamples.filter(s=>s.id!==removeSample));setRemoveSample(null)}}>Remover amostra</button></div></Modal>}</>}
function FieldResults({rows}:{rows:DraftResult[]}){
 return <section>
  <h3>Medições de campo</h3>
  {rows.length?<div className="table-wrap"><table>
   <thead><tr><th>Parâmetro</th><th>Resultado</th><th>Unidade</th></tr></thead>
   <tbody>{rows.map(row=><tr key={row.id}><td>{row.parameter}</td><td>{row.result||'Pendente'}</td><td>{row.unit||'—'}</td></tr>)}</tbody>
  </table></div>:<p>Nenhuma medição de campo registrada para esta amostra.</p>}
 </section>
}

function WaterResults({rows,onChange}:{rows:DraftResult[];onChange:(rows:DraftResult[])=>void}){const [selection,setSelection]=useState('');const [remove,setRemove]=useState<string|null>(null);function change(id:string,key:keyof DraftResult,value:string){onChange(rows.map(row=>row.id===id?{...row,[key]:value}:row))}const available=waterCatalog.filter(p=>!rows.some(r=>r.id===p.id));return <div className="results-editor"><Notice>Resultados aceitam textos como “&lt; 0,01”, “Ausente” ou “Não realizado”. Nenhum cálculo ou julgamento de conformidade é aplicado automaticamente.</Notice><div className="catalog-controls"><label className="field">Adicionar ensaio do catálogo<select value={selection} onChange={e=>setSelection(e.target.value)}><option value="">Selecione um parâmetro</option>{available.map(p=><option key={p.id} value={p.id}>{p.group==='BACTERIOLOGICAL'?'Bacteriológico':'Físico-químico'} · {p.parameter}</option>)}</select></label><button type="button" className="button" disabled={!selection} onClick={()=>{const parameter=waterCatalog.find(p=>p.id===selection);if(parameter)onChange([...rows,newWaterResult(parameter)]);setSelection('')}}><Plus size={15}/>Adicionar</button><button type="button" className="button" onClick={()=>onChange([...rows,{id:newDraftId(),parameter:'',result:'',assayDate:'',unit:'',method:'',reference:'',group:'PHYSICOCHEMICAL'}])}>Ensaio personalizado</button></div>{(['PHYSICOCHEMICAL','BACTERIOLOGICAL'] as AnalysisGroup[]).map(group=><section className="water-result-group" key={group}><div className="subsection-heading"><h3>{group==='PHYSICOCHEMICAL'?'Ensaios físico-químicos':'Ensaios bacteriológicos'}</h3><Badge>{rows.filter(r=>r.group===group).length} ensaios</Badge></div>{!rows.some(r=>r.group===group)?<div className="compact-empty">Use o catálogo para adicionar os ensaios deste grupo.</div>:<div className="table-wrap"><table className="results-input-table"><thead><tr><th>PARÂMETRO / GRUPO</th><th>RESULTADO</th><th>DATA DO ENSAIO</th><th>UNIDADE</th><th>LQ</th><th>CRITÉRIO</th><th>MÉTODO</th><th/></tr></thead><tbody>{rows.filter(r=>r.group===group).map(row=><tr key={row.id}><td><input required aria-label={'Parâmetro '+row.parameter} readOnly={isSourceResult(row.id)} value={row.parameter} onChange={e=>change(row.id,'parameter',e.target.value)}/><select aria-label={'Grupo de '+row.parameter} disabled={isSourceResult(row.id)} value={row.group} onChange={e=>change(row.id,'group',e.target.value)}><option value="PHYSICOCHEMICAL">Físico-químico</option><option value="BACTERIOLOGICAL">Bacteriológico</option></select></td><td><input aria-label={'Resultado de '+row.parameter} placeholder={isSourceResult(row.id)?"Pendente":"Ex.: 7,20"} readOnly={isSourceResult(row.id)} value={row.result} onChange={e=>change(row.id,'result',e.target.value)}/></td><td><input type="date" aria-label={'Data do ensaio de '+row.parameter} readOnly={row.id.startsWith('os-ensaio-')} value={row.assayDate} onChange={e=>change(row.id,'assayDate',e.target.value)}/></td><td><input aria-label={'Unidade de '+row.parameter} readOnly={isSourceResult(row.id)} value={row.unit} onChange={e=>change(row.id,'unit',e.target.value)}/></td><td><input aria-label={'LQ de '+row.parameter} maxLength={40} readOnly={row.id.startsWith('os-ensaio-')} value={row.quantificationLimit||''} onChange={e=>change(row.id,'quantificationLimit',e.target.value)}/></td><td><input aria-label={'Referência de '+row.parameter} placeholder="Informar limite / faixa" readOnly={row.id.startsWith('os-ensaio-')} value={row.reference} onChange={e=>change(row.id,'reference',e.target.value)}/></td><td><input aria-label={'Método de '+row.parameter} readOnly={isCalculationResult(row.id)||row.id.startsWith('os-ensaio-')} value={row.method} onChange={e=>change(row.id,'method',e.target.value)}/></td><td><button type="button" className="icon-button danger" disabled={isSourceResult(row.id)} aria-label={'Remover ensaio '+row.parameter} onClick={()=>row.result?setRemove(row.id):onChange(rows.filter(r=>r.id!==row.id))}><Trash2 size={15}/></button></td></tr>)}</tbody></table></div>}</section>)}<p className="editor-hint">Métodos iniciais foram transcritos do modelo enviado e devem ser conferidos pelo responsável técnico. Preencha ou confira as referências de cada ensaio.</p>{remove&&<Modal title="Remover ensaio preenchido?" onClose={()=>setRemove(null)}><p>O parâmetro e seu resultado serão removidos do preenchimento atual.</p><div className="modal-actions"><button className="button" onClick={()=>setRemove(null)}>Cancelar</button><button className="button primary" onClick={()=>{onChange(rows.filter(r=>r.id!==remove));setRemove(null)}}>Remover ensaio</button></div></Modal>}</div>}
function SoilResults({data,update}:{data:StructuredReportDraftDTO;update:<K extends keyof StructuredReportDraftDTO>(key:K,value:StructuredReportDraftDTO[K])=>void}){const [parameter,setParameter]=useState('');const [remove,setRemove]=useState<string|null>(null);const available=soilCatalog.filter(p=>!data.soilParameters.some(row=>row.id===p.id));function removeParameter(id:string){update('soilParameters',data.soilParameters.filter(p=>p.id!==id));update('soilSamples',data.soilSamples.map(s=>({...s,results:Object.fromEntries(Object.entries(s.results).filter(([key])=>key!==id))})))}return <div className="results-editor"><Notice>{data.orderSource?.calculations?'Os resultados calculados vêm das fichas aprovadas. Você pode acrescentar resultados complementares.':'Informe os resultados de cada amostra. Para usar cálculos aprovados de SB, CTC e saturação, inicie o laudo pela OS encerrada.'}</Notice><div className="catalog-controls"><label className="field">Adicionar parâmetro<select value={parameter} onChange={e=>setParameter(e.target.value)}><option value="">Selecione do catálogo</option>{available.map(p=><option key={p.id} value={p.id}>{p.parameter} · {p.unit}</option>)}</select></label><button type="button" className="button" disabled={!parameter} onClick={()=>{const row=soilCatalog.find(p=>p.id===parameter);if(row)update('soilParameters',[...data.soilParameters,{...row}]);setParameter('')}}><Plus size={15}/>Adicionar</button><button type="button" className="button" onClick={()=>update('soilParameters',[...data.soilParameters,{id:newDraftId(),parameter:'',unit:'',method:'',reference:'',group:'SOIL'}])}>Parâmetro personalizado</button></div><div className="subsection-heading"><h3>Comparação por amostra</h3><Badge>{data.soilSamples.length} {data.soilSamples.length===1?'amostra':'amostras'}</Badge></div><div className="table-wrap soil-matrix"><table className="results-input-table"><thead><tr><th>PARÂMETRO</th><th>UNIDADE</th>{data.soilSamples.map((s,i)=><th key={s.id}>{s.analyticalCode||`AMOSTRA ${i+1}`}<small>{s.identification} · {s.depth}</small></th>)}<th/></tr></thead><tbody>{data.soilParameters.map(p=><tr key={p.id}><td><input required aria-label={'Parâmetro '+p.parameter+' '+p.unit} readOnly={isSourceResult(p.id)} value={p.parameter} onChange={e=>update('soilParameters',data.soilParameters.map(row=>row.id===p.id?{...row,parameter:e.target.value}:row))}/>{isSourceResult(p.id)?<small className="cell-sub">{[p.method,p.reference].filter(Boolean).join(' · ')}</small>:<>
 <input aria-label={'Método de '+p.parameter} placeholder="Método" value={p.method} onChange={e=>update('soilParameters',data.soilParameters.map(row=>row.id===p.id?{...row,method:e.target.value}:row))}/>
 <input aria-label={'Referência de '+p.parameter} placeholder="Referência" value={p.reference} onChange={e=>update('soilParameters',data.soilParameters.map(row=>row.id===p.id?{...row,reference:e.target.value}:row))}/>
 </>}</td><td><input aria-label={'Unidade '+p.parameter+' '+p.unit} readOnly={isSourceResult(p.id)} value={p.unit} onChange={e=>update('soilParameters',data.soilParameters.map(row=>row.id===p.id?{...row,unit:e.target.value}:row))}/></td>{data.soilSamples.map((sample,i)=><td key={sample.id}><input aria-label={`${p.parameter} ${p.unit} · ${sample.analyticalCode||'amostra '+(i+1)}`} readOnly={isSourceResult(p.id)} placeholder={isSourceResult(p.id)&&Object.hasOwn(sample.results,p.id)?"Pendente":"—"} value={sample.results[p.id]||''} onChange={e=>update('soilSamples',data.soilSamples.map(s=>s.id===sample.id?{...s,results:{...s.results,[p.id]:e.target.value}}:s))}/></td>)}<td><button className="icon-button danger" type="button" disabled={isSourceResult(p.id)} aria-label={'Remover parâmetro '+p.parameter+' '+p.unit} onClick={()=>data.soilSamples.some(s=>s.results[p.id])?setRemove(p.id):removeParameter(p.id)}><Trash2 size={15}/></button></td></tr>)}</tbody></table></div><p className="editor-hint">Campos sem resultado aparecem como “—” na prévia. Não são interpretados como zero. Use a rolagem horizontal para comparar mais amostras.</p>{remove&&<Modal title="Remover parâmetro preenchido?" onClose={()=>setRemove(null)}><p>O parâmetro e os seus resultados em todas as amostras serão descartados deste preenchimento.</p><div className="modal-actions"><button className="button" onClick={()=>setRemove(null)}>Cancelar</button><button className="button primary" onClick={()=>{removeParameter(remove);setRemove(null)}}>Remover parâmetro</button></div></Modal>}</div>}
function PdfImport(){
 const {demo}=usePaths()
 const {user}=useAuth()
 const navigate=useNavigate()
 const canWrite=!demo&&SECURE_API_ENABLED&&!!user
 const saving=useRef(false)
 const [pending,setPending]=useState(false)
 const reportDestination=useNewReportDestination()
 async function upload(){
  if(!canWrite||!file||!ack||saving.current)return
  saving.current=true
  setPending(true)
  setError('')
  try{
   const report=await reportsService.importPdfDraft({reportKind:'PDF_UPLOAD',file,identification,customerName:client,notes},user.laboratoryId||'')
   navigate(reportDestination(report.id),{replace:true,state:{feedback:'PDF importado como rascunho privado.'}})
  }catch(error){setError(error instanceof Error?error.message:'Não foi possível importar o PDF.')}
  finally{saving.current=false;setPending(false)}
 }
 const [file,setFile]=useState<File|null>(null);const [url,setUrl]=useState('');const [error,setError]=useState('');const [checking,setChecking]=useState(false);const [drag,setDrag]=useState(false);const [identification,setIdentification]=useState('');const [client,setClient]=useState('');const [notes,setNotes]=useState('');const [review,setReview]=useState(false);const [ack,setAck]=useState(false);const [remove,setRemove]=useState(false);const input=useRef<HTMLInputElement>(null);const selectionId=useRef(0);useEffect(()=>{if(!file){setUrl('');return}const localUrl=URL.createObjectURL(new Blob([file],{type:'application/pdf'}));setUrl(localUrl);return()=>URL.revokeObjectURL(localUrl)},[file]);useEffect(()=>()=>{selectionId.current++},[]);async function selectFiles(files:FileList|null){if(saving.current||!files?.length)return;const token=++selectionId.current;setError('');setReview(false);setAck(false);setChecking(false);setFile(null);if(files.length!==1){setError('Selecione apenas um PDF por laudo.');return}setChecking(true);try{await validateLocalPdf(files[0]);if(token===selectionId.current)setFile(files[0])}catch(e){if(token===selectionId.current)setError(e instanceof Error?e.message:'Não foi possível ler o arquivo.')}finally{if(token===selectionId.current)setChecking(false);if(input.current)input.current.value=''}}function submit(e:FormEvent){e.preventDefault();if(!file){setError('Selecione um PDF para conferir o documento.');return}setError('');setReview(true)}return <><Notice><strong>Seu fluxo do Office está preservado.</strong> Selecione o PDF e confira todas as páginas. {canWrite?'Use um PDF ainda não publicado e sem assinatura digital. O original ficará privado no rascunho.':'O arquivo fica apenas no navegador durante a demonstração.'}</Notice><div className="pdf-import-layout"><Panel title="Documento e identificação" subtitle="Uma forma simples de continuar com seus modelos atuais."><form onSubmit={submit} className="pdf-import-form"><fieldset disabled={pending} style={{border:0,margin:0,padding:0,minWidth:0}}><div className={'pdf-dropzone '+(drag?'dragging':'')} onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);void selectFiles(e.dataTransfer.files)}}><UploadCloud size={35} strokeWidth={1.4}/><strong>{checking?'Conferindo arquivo…':file?'PDF selecionado':'Arraste seu PDF para cá'}</strong><p>{file?file.name:'ou selecione o arquivo exportado pelo Office'}</p><button className="button" type="button" disabled={checking} onClick={()=>input.current?.click()}>{file?'Substituir PDF':'Selecionar PDF'}</button><input ref={input} type="file" accept="application/pdf,.pdf" aria-label="Selecionar PDF para prévia local" className="file-input" onChange={e=>void selectFiles(e.target.files)}/><small>Um arquivo PDF · até 20 MB · conferência local</small></div>{file&&<div className="selected-pdf"><FileText size={21}/><div><strong>{file.name}</strong><small>{(file.size/1024/1024).toFixed(2)} MB · não enviado</small></div><button className="icon-button danger" type="button" aria-label="Remover PDF selecionado" onClick={()=>setRemove(true)}><Trash2 size={16}/></button></div>}{error&&<div className="error" role="alert">{error}</div>}<div className="form-grid"> <label className="field">Número / identificação do laudo *<input required value={identification} onChange={e=>{setIdentification(e.target.value);setAck(false);setReview(false)}} placeholder="Mantenha a identificação do documento"/></label><label className="field">Cliente / interessado *<input required value={client} onChange={e=>{setClient(e.target.value);setAck(false);setReview(false)}}/></label><label className="field full-width">Observações internas<textarea rows={3} value={notes} onChange={e=>{setNotes(e.target.value);setAck(false);setReview(false)}} placeholder="Informações de organização; não são inseridas no PDF nesta prévia."/></label></div><button className="button primary" disabled={!file||checking} type="submit"><Eye size={16}/>Conferir importação</button></fieldset></form></Panel><Panel title="Prévia do PDF original" subtitle="O conteúdo do arquivo selecionado é preservado." action={<Badge>{file?'LOCAL · NÃO ENVIADO':'AGUARDANDO PDF'}</Badge>}>{file&&url?<div className="local-pdf-view"><iframe src={url} title="Prévia local do PDF selecionado"/><a className="text-link" href={url} target="_blank" rel="noreferrer">Abrir PDF local em outra aba<ArrowRight size={15}/></a><p>Esta visualização não verifica assinaturas digitais existentes.</p></div>:<div className="pdf-empty"><FileText size={48} strokeWidth={1}/><h3>Seu documento aparece aqui</h3><p>Selecione um PDF para visualizar as páginas antes da futura emissão.</p></div>}</Panel></div>{review&&file&&<Panel title="Conferência da importação" action={<Badge tone="demo">{canWrite?'RASCUNHO PRIVADO':'PRÉVIA LOCAL'}</Badge>}><div className="structured-review"><div className="review-facts">{[['Identificação',identification],['Cliente',client],['Arquivo',file.name],['Tamanho',(file.size/1024/1024).toFixed(2)+' MB']].map(([name,value])=><div key={name}><small>{name}</small><strong>{value}</strong></div>)}</div>{notes&&<p className="import-notes">Observações internas: {notes}</p>}<label className="review-ack"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/>Conferi o conteúdo e a identificação do PDF e confirmo que ele ainda não foi publicado.</label><div className="emission-pipeline"><span><Eye size={15}/>Conferência</span><ArrowRight size={13}/><span>Inclusão do QR Code</span><ArrowRight size={13}/><span><LockKeyhole size={15}/>Assinatura A1</span></div><button className="button primary" disabled={!canWrite||!ack||pending} onClick={()=>void upload()}>{pending?'Importando…':'Importar como rascunho'}</button></div></Panel>}{remove&&<Modal title="Remover o PDF selecionado?" onClose={()=>setRemove(false)}><p>O arquivo será removido desta aba. O arquivo original no seu computador permanece intacto.</p><div className="modal-actions"><button className="button" onClick={()=>setRemove(false)}>Cancelar</button><button className="button primary" onClick={()=>{setFile(null);setReview(false);setAck(false);setRemove(false)}}>Remover da prévia</button></div></Modal>}</>}
