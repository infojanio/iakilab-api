import { DocumentArchiveStatus } from '../components/DocumentArchiveStatus'
import { benchService,type Projection } from '../services/bench'
import { ordersService } from '../services/service-orders'
import {useEffect,useRef,useState} from 'react'
import {Link,useLocation,useParams,useSearchParams} from 'react-router-dom'
import {Plus,ArrowUpRight,ChevronLeft,ChevronRight,FileText} from 'lucide-react'
import {Heading,Panel,Badge,SearchBox,Status,Empty,Skeleton,Modal,usePaths} from '../components/common'
import {demoReports,date,statusLabels} from '../data/demo'
import {reportsService} from '../services/reports'
import {describeSigner, issuanceFailureMessage, type SignerStatus} from '../services/report-signing'
import {ApiError,authorizedPdfUrl} from '../services/api'
import {AuthorizedReportPdf} from '../components/AuthorizedReportPdf'
import { RectificationPdf, ReportVersions } from '../components/ReportVersions'
import { OrderInspectionNotes } from '../components/OrderInspectionNotes'
import { StructuredPdfPreview } from '../components/StructuredPdfPreview'
import {useAuth} from '../context/AuthContext'
import type {Report,ReportStatus} from '../types/report'
export function Reports(){const {demo,base}=usePaths();const {user}=useAuth();const [rows,setRows]=useState<Report[]>([]);const [page,setPage]=useState(1);const [totalPages,setTotalPages]=useState(1);const [search,setSearch]=useState('');const [params]=useSearchParams();const [status,setStatus]=useState(params.get('status')||'');const [start,setStart]=useState('');const [end,setEnd]=useState('');const [error,setError]=useState('');const [loading,setLoading]=useState(false);const [retry,setRetry]=useState(0);useEffect(()=>{if(demo)return;let active=true;setLoading(true);setError('');setRows([]);reportsService.list({page,perPage:8,search,status:status as ReportStatus||undefined,startDate:start,endDate:end},user?.laboratoryId||'').then(r=>{if(active){setRows(r.reports);setTotalPages(r.totalPages)}}).catch(e=>{if(active){setError(e.message);setRows([])}}).finally(()=>active&&setLoading(false));return()=>{active=false}},[demo,user?.laboratoryId,page,search,status,start,end,retry]);const filtered=demoReports.filter(r=>(!search||`${r.customerName} ${r.identification}`.toLowerCase().includes(search.toLowerCase()))&&(!status||r.status===status)&&(!start||(r.createdAt||'')>=start)&&(!end||(r.createdAt||'')<=end));const pages=demo?Math.max(1,Math.ceil(filtered.length/8)):totalPages;const display=demo?filtered.slice((page-1)*8,page*8):rows;function reset(){setSearch('');setStatus('');setStart('');setEnd('');setPage(1)}return <><Heading eyebrow="GESTÃO DOCUMENTAL" title="Laudos" description="Organize os documentos e acompanhe cada etapa da emissão." action={<Link className="button primary" to={base+'/reports/new'}><Plus size={18}/>Novo laudo</Link>}/><div className="report-summary">{[['Todos os laudos','24'],['Aguardando validação','6'],['Assinados','6']].map(([label,count])=><div key={label}><span>{label}</span><strong>{demo?count:'—'}</strong></div>)}<Badge tone="demo">{demo?'DEMONSTRAÇÃO':'ACESSO AUTENTICADO'}</Badge></div><Panel><div className="filters"><SearchBox value={search} onChange={v=>{setSearch(v);setPage(1)}} placeholder="Buscar por cliente ou identificação…"/><label>Status<select value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}><option value="">Todos os status</option>{Object.entries(statusLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><label>De<input aria-label="Data inicial" type="date" value={start} max={end||undefined} onChange={e=>{setStart(e.target.value);setPage(1)}}/></label><label>Até<input aria-label="Data final" type="date" min={start||undefined} value={end} onChange={e=>{setEnd(e.target.value);setPage(1)}}/></label><button className="text-button" onClick={reset}>Limpar</button></div>{error&&<div className="error" role="alert">{error}<button onClick={()=>setRetry(x=>x+1)}>Tentar novamente</button></div>}{loading?<Skeleton/>:<div className="table-wrap"><table><thead><tr><th>IDENTIFICAÇÃO</th><th>CLIENTE</th><th>TIPO DE AMOSTRA</th><th>EMISSÃO</th><th>STATUS</th><th/></tr></thead><tbody>{display.map(r=><tr key={r.id}><td><Link className="report-id" to={base+'/reports/'+r.id}><FileText size={15}/>{r.identification||r.id.slice(0,8)}</Link></td><td>{r.customerName||'—'}</td><td>{r.sampleType||'—'}</td><td>{date(r.createdAt)}</td><td><Status value={r.status}/></td><td><Link className="table-action" aria-label="Ver detalhes" to={base+'/reports/'+r.id}><ArrowUpRight size={17}/></Link></td></tr>)}</tbody></table>{!display.length&&<Empty description={demo?"Ajuste os filtros.":"Nenhum laudo corresponde aos filtros do laboratório."}/>}</div>}<div className="pagination"><span>{demo?`${filtered.length} registros demonstrativos`:'Resultados da API'} · Página {page} de {pages}</span><div><button className="button small" disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={15}/>Anterior</button><button className="button small" disabled={page>=pages} onClick={()=>setPage(p=>p+1)}>Próxima<ChevronRight size={15}/></button></div></div></Panel></>}
export function ReportDetail(){
 const {id}=useParams()
 const {demo}=usePaths()
 const {user}=useAuth()
 return <ReportDetailContent key={JSON.stringify([id,demo,user?.laboratoryId,user?.id])} id={id}/>
}
function ReportDetailContent({id}:{id?:string}){
 const {demo,base}=usePaths()
 const {user}=useAuth()
 const location=useLocation()
 const [params]=useSearchParams()
 const intendedOrder=!demo?params.get('os'):null
 const [confirmIssue,setConfirmIssue]=useState(false)
 const [returning,setReturning]=useState(false)
 const [returnReason,setReturnReason]=useState('')
 const [preview,setPreview]=useState(false)
 const [feedback,setFeedback]=useState<string>(location.state?.feedback||'')
 const [actionError,setActionError]=useState('')
 const [pending,setPending]=useState(false)
 const saving=useRef(false)
 const [reload,setReload]=useState(0)
 const [signer,setSigner]=useState<SignerStatus>()
 const [signerLoadError,setSignerLoadError]=useState(false)
 const canIssue = !demo && user?.role === 'ADMIN'
 useEffect(() => {
  if (!canIssue) return
  let active = true
  setSigner(undefined)
  setSignerLoadError(false)
  reportsService.signerStatus(user?.laboratoryId || '')
   .then(status => { if (active) setSigner(status) })
   .catch(() => { if (active) setSignerLoadError(true) })
  return () => { active = false }
 }, [canIssue, user?.laboratoryId, reload])
 async function transition(action:'submit'|'validate'|'return'|'issue',reason?:string){
  if(demo||!user||!report?.revision||saving.current)return
  saving.current=true
  setPending(true)
  setFeedback('')
  setActionError('')
  try{
   await reportsService.transition(report.id,user.laboratoryId||'',report.revision,action,reason)
   if(action==='return'){setReturning(false);setReturnReason('')}
   setFeedback({submit:'Laudo enviado para revisão.',validate:'Laudo validado.',return:'Laudo devolvido para ajustes.',issue:'Laudo emitido, assinado e disponível para consulta.'}[action])
   setLoading(true)
   setReload(value=>value+1)
  }catch(error){
   if(error instanceof ApiError&&error.status===409){
    setActionError('O laudo mudou. Confira a revisão atual antes de realizar outra ação.')
    setLoading(true)
    setReload(value=>value+1)
   }else setActionError(error instanceof Error?error.message:'Não foi possível atualizar o laudo.')
   if(action==='issue'){setLoading(true);setReload(value=>value+1)}
  }finally{saving.current=false;setPending(false)}
 }
 async function attachToOrder() {
  if(!intendedOrder||!report||!user||saving.current)return
  saving.current=true
  setPending(true)
  setActionError('')
  try {
   await ordersService.attach(intendedOrder,'reports',report.id,user.laboratoryId)
   setFeedback('Laudo vinculado à ordem de serviço.')
   setReload(value=>value+1)
  } catch(error) {
   setActionError(error instanceof Error?error.message:'Não foi possível vincular o laudo à ordem de serviço.')
  } finally { saving.current=false;setPending(false) }
 }
const [report,setReport]=useState<Report|null>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState('');useEffect(()=>{let active=true;setError('');setLoading(true);setReport(null);if(demo){setReport(demoReports.find(r=>r.id===id)||null);setLoading(false);return}reportsService.byId(id||'',user?.laboratoryId||'').then(r=>active&&setReport(r)).catch(e=>active&&setError(e.message)).finally(()=>active&&setLoading(false));return()=>{active=false}},[demo,id,user?.laboratoryId,reload]);const pdf=demo?null:authorizedPdfUrl(report?.signedPdfUrl);const results=Array.isArray(report?.analysisResults)?report.analysisResults:[];
 const needsCorrectedPdf=Boolean(report?.rectifiesId&&report.reportKind==='PDF_UPLOAD'&&!report.originalPdfUrl)
 const needsOrderLink=Boolean(intendedOrder&&report&&!report.serviceOrderId)
 const orderSource=report?.draftData?.orderSource
 const soilSource=report?.reportKind==='SOIL'&&report.status!=='ASSINADO'&&orderSource?.calculations ? orderSource : undefined
 const [soilFreshness,setSoilFreshness]=useState<'checking'|'current'|'stale'|'unavailable'>('checking')
 useEffect(()=>{
  if(!soilSource)return
  let active=true
  setSoilFreshness('checking')
  ordersService.detail(soilSource.orderId,user?.laboratoryId).then(order=>{
   if(!active)return
   const current=soilSource.sampleIds.every(id=>order.samples.some(sample=>
    sample.id===id&&sample.approvedCalculation?.version===soilSource.calculations?.[id]))
   setSoilFreshness(current?'current':'stale')
  }).catch(()=>{if(active)setSoilFreshness('unavailable')})
  return()=>{active=false}
 },[soilSource,user?.laboratoryId,reload])
 const reportMethodSource=!demo&&report?.status!=='ASSINADO'?orderSource:undefined
 const [pendingSheets,setPendingSheets]=useState<Projection[]>([])
 const [methodStale,setMethodStale]=useState(false)
 useEffect(()=>{
  setMethodStale(false);setPendingSheets([])
  if(!reportMethodSource)return
  let active=true
  benchService(user?.laboratoryId).projection(reportMethodSource.orderId,reportMethodSource.sampleIds).then(rows=>{
   const pins=reportMethodSource.assays??{}
   if(active)setPendingSheets(rows.filter(row=>!row.approved||pins[row.assayId]?.revision!==row.revision))
   if(active)setMethodStale(rows.length!==Object.keys(pins).length||rows.some(row=>
    !row.approved||pins[row.assayId]?.revision!==row.revision))
  }).catch(()=>{})
  return()=>{active=false}
 },[reportMethodSource,user?.laboratoryId,reload])
 const methodSamples=new Set(Object.values(orderSource?.assays??{}).map(pin=>pin.sampleId))
 const soilApprovalPending=report?.reportKind==='SOIL'&&Boolean(orderSource?.soilAnalysisRequired&&!orderSource.calculations&&!orderSource.sampleIds.every(id=>methodSamples.has(id)))
 const soilStale=methodStale||Boolean(soilSource&&soilFreshness==='stale')
 const benchPending=orderSource?.sampleIds.some(sampleId=>!orderSource.bench[sampleId]?.trim()&&!orderSource.calculations?.[sampleId]&&!methodSamples.has(sampleId))??false
 const orderPath=(report?.serviceOrderId||intendedOrder)?base+'/service-orders/'+(report?.serviceOrderId||intendedOrder)+'#proxima-acao':undefined
 const canPreview = report?.status !== 'ASSINADO' && (report?.reportKind === 'WATER' || report?.reportKind === 'SOIL')
 const reportActions=!demo&&!loading&&!error&&report?.revision&&user&&<div className="order-row-actions">
  {canPreview&&<button className={report.status==='RASCUNHO'&&!needsOrderLink&&!benchPending&&!soilApprovalPending&&!soilStale&&!needsCorrectedPdf?'button':'button primary'} onClick={()=>setPreview(true)}>Conferir prévia</button>}
  {needsOrderLink&&<button className="button primary" disabled={pending} onClick={()=>void attachToOrder()}>Vincular laudo à OS</button>}
  {report.status==='RASCUNHO'&&<>
   {(report.reportKind==='WATER'||report.reportKind==='SOIL')&&<Link className="button" to={base+'/reports/'+report.id+'/edit'+(intendedOrder?'?'+new URLSearchParams({os:intendedOrder}):'')}>Editar rascunho</Link>}
   {!needsOrderLink&&<button className="button primary" disabled={pending||needsCorrectedPdf||benchPending||soilApprovalPending||soilStale} onClick={()=>void transition('submit')}>Enviar para revisão</button>}
  </>}
  {report.status==='AGUARDANDO_VALIDACAO'&&user.role==='ADMIN'&&<>
   <button className="button" disabled={pending} onClick={()=>setReturning(true)}>Devolver para ajustes</button>
   <button className="button primary" disabled={pending||soilStale} onClick={()=>void transition('validate')}>Validar laudo</button>
  </>}
  {report.status==='VALIDADO'&&user.role==='ADMIN'&&soilStale&&
   <button className="button primary" disabled={pending} onClick={()=>setReturning(true)}>Reabrir para atualizar os cálculos</button>}
  {report.status==='VALIDADO'&&user.role==='ADMIN'&&!soilStale&&signer&&(signer.status==='VALID'||signer.status==='EXPIRING_SOON')&&
   <button className="button primary" disabled={pending} onClick={()=>setConfirmIssue(true)}>
    {report.signatureStatus==='FAILED'?'Tentar emissão novamente':'Emitir e assinar'}
   </button>}
  {report.status==='ASSINADO'&&pdf&&<a className="button primary" href="#pdf-assinado">Abrir PDF assinado</a>}
  {report.publicCode&&<Link className="button" to={'/consulta?code='+encodeURIComponent(report.publicCode)}>Abrir consulta pública</Link>}
  {pending&&<span role="status">Atualizando laudo…</span>}
 </div>
return <><Link className="back-link" to={orderPath||base+'/reports'}><ChevronLeft size={16}/>{orderPath?'Voltar à ordem de serviço':'Voltar aos laudos'}</Link><Heading eyebrow="DOCUMENTO LABORATORIAL" title={report?.identification||'Detalhes do laudo'} description="Dados da amostra, resultados e rastreabilidade em um só lugar." action={reportActions||undefined} />
 {feedback&&<p role="status">{feedback}</p>}
 {report&&<p>Origem · {orderSource?'Ordem de serviço e fichas da bancada':report.reportKind==='PDF_UPLOAD'?'PDF importado':'Registro manual'}</p>}
 {report?.status==='AGUARDANDO_VALIDACAO'&&user?.role!=='ADMIN'&&<p role="status">A validação aguarda um administrador do laboratório.</p>}
 {needsOrderLink&&<p role="status">Vincule o laudo à ordem de serviço antes de enviá-lo para revisão.</p>}
 {!demo&&report?.status==='ASSINADO'&&<Panel title="Cópia externa do PDF" action=
  {<button className="button" onClick={()=>setReload(value=>value+1)}>Atualizar situação</button>}>
  <div className="order-row-actions"><DocumentArchiveStatus archive={report.archive}/></div>
 </Panel>}
 {!demo&&report&&(report.status==='ASSINADO'||report.rectifiesId)&&<ReportVersions key={report.id+':'+reload} reportId={report.id} laboratoryId={user?.laboratoryId||''} base={base}/>}
 {!demo&&report?.rectifiesId&&report.reportKind==='PDF_UPLOAD'&&report.status==='RASCUNHO'&&report.revision&&
  <RectificationPdf key={report.revision} reportId={report.id} revision={report.revision} laboratoryId={user?.laboratoryId||''}
   onSaved={()=>{setFeedback('PDF corrigido anexado ao rascunho.');setReload(value=>value+1)}}/>}
 {!demo&&report?.serviceOrderId&&(orderSource?<Panel title={'Origem · OS '+(report.draftData?.orderReference??'')}>
  {orderPath&&<Link to={orderPath}>Abrir ordem de serviço</Link>}
  {orderSource.assays&&<ul aria-label="Ensaios usados no laudo">
   {Object.entries(orderSource.assays).map(([id,pin])=><li key={id}>
    {report.draftData?.soilSamples?.find(sample=>sample.id===pin.sampleId)?.analyticalCode||report.draftData?.sampleCode} · método v{pin.methodVersion} · revisão {pin.revision}
   </li>)}
  </ul>}
  {orderSource.calculations&&<ul aria-label="Fichas de cálculo usadas no laudo">
   {Object.entries(orderSource.calculations).map(([id,version])=><li key={id}>
    {report.draftData?.soilSamples?.find(sample=>sample.id===id)?.analyticalCode || report.draftData?.sampleCode || 'Amostra'} · ficha de cálculo v{version}
   </li>)}
  </ul>}
  {report.draftData?.receiptRemarks&&<p style={{whiteSpace:'pre-wrap'}}>Ressalvas de recebimento: {report.draftData.receiptRemarks}</p>}
  {soilApprovalPending&&<p role="status">Aplique ao rascunho as fichas de solo aprovadas para enviar à revisão.</p>}
  {reportMethodSource&&pendingSheets.map(row=><p key={row.assayId}>
   <Link to={base+'/service-orders/'+reportMethodSource.orderId+'/calculations?'+new URLSearchParams({matriz:report.reportKind??'WATER',amostra:row.sampleId})}>
    Abrir bancada · {row.sampleIdentification} · {row.methodName} v{row.methodVersion}
   </Link> · {row.approved?'Reaplicar ao rascunho':'Aguardando aprovação · '+row.pendingParameters?.join(', ')}
  </p>)}
  {soilStale&&<p role="alert">Uma análise foi revisada. Aplique as fichas atuais e confira o laudo novamente antes da validação ou emissão.</p>}
  {soilSource&&soilFreshness==='unavailable'&&<p role="status">Não foi possível consultar a versão atual das fichas.</p>}
  {report.status==='RASCUNHO'&&benchPending&&!soilApprovalPending&&<p role="status">Há resultados de bancada pendentes. Após registrá-los, atualize os dados da origem na edição do rascunho.</p>}
 </Panel>:<OrderInspectionNotes key={report.serviceOrderId} orderId={report.serviceOrderId} base={base} laboratoryId={user?.laboratoryId}/>)}
 {actionError&&<p className="error" role="alert">{actionError}</p>}
 {!actionError&&!demo&&report?.status==='VALIDADO'&&report.signatureStatus==='FAILED'&&
  <p className="error" role="alert">{issuanceFailureMessage(report.issuanceFailureCode || '')}</p>}
 {canIssue&&report?.status==='VALIDADO'&&<Panel title="Certificado A1 do laboratório">
  {signerLoadError?<button className="button primary" onClick={()=>setReload(value=>value+1)}>Consultar certificado novamente</button>
   : signer&&signer.status!=='VALID'&&signer.status!=='EXPIRING_SOON'&&
    <Link className="button primary" to={base+'/certificate-a1'} state={{returnReportId:report.id}}>Regularizar certificado A1</Link>}
  <p role="status">{signer ? describeSigner(signer) : signerLoadError ? 'Não foi possível consultar o certificado.' : 'Consultando o certificado…'}</p>
  {signer&&'validFrom' in signer&&<p>Validade de {certificateDate(signer.validFrom)} a {certificateDate(signer.validUntil)}.</p>}
 </Panel>}
 {returning&&<Modal title="Devolver laudo para ajustes" onClose={()=>{if(!pending)setReturning(false)}}>
  <form onSubmit={event=>{event.preventDefault();if(returnReason.trim())void transition('return',returnReason.trim())}}>
   <label className="field">Motivo da devolução<textarea value={returnReason} onChange={event=>setReturnReason(event.target.value)} required maxLength={2000} disabled={pending}/></label>
   {actionError&&<p role="alert" className="error">{actionError}</p>}
   <button className="button primary" disabled={pending||!returnReason.trim()}>Confirmar devolução</button>
  </form>
 </Modal>}{confirmIssue&&<Modal title="Emitir e publicar laudo" onClose={()=>setConfirmIssue(false)}>
  <p>O PDF final ficará acessível a quem tiver o link ou o QR Code após a verificação da assinatura.</p>
  <button className="button primary" onClick={()=>{setConfirmIssue(false);void transition('issue')}}>Confirmar emissão</button>
 </Modal>}{preview&&canPreview&&report&&<Modal title="Prévia do laudo" onClose={()=>setPreview(false)}><StructuredPdfPreview reportId={report.id} laboratoryId={user?.laboratoryId||''}/></Modal>}
 {loading?<Skeleton/>:error?<div className="error">{error}</div>:!report?<Empty title="Laudo não encontrado"/>:<><div className="workflow">{Object.entries(statusLabels).map(([value,label],i)=><div key={value} className={report.status===value?'selected':''}><span>{i+1}</span>{label}{i<3&&<ChevronRight size={16}/>}</div>)}</div><div className="detail-grid"><Panel title="Cliente e identificação" action={<Status value={report.status}/>}><dl><dt>Cliente</dt><dd>{report.customerName||'—'}</dd><dt>CPF / CNPJ</dt><dd>{report.document||'—'}</dd><dt>E-mail</dt><dd>{report.email||'—'}</dd><dt>Telefone</dt><dd>{report.phone||'—'}</dd><dt>Endereço</dt><dd>{report.address||'—'}</dd><dt>Emissão</dt><dd>{date(report.createdAt)}</dd></dl></Panel><Panel title="Amostra e coleta"><dl><dt>Tipo</dt><dd>{report.sampleType||'—'}</dd><dt>Origem</dt><dd>{report.sampleOrigin||'—'}</dd><dt>Data de entrada</dt><dd>{date(report.entryDate)}</dd><dt>Coleta</dt><dd>{date(report.collectionDate)} · {report.collectionTime||'—'}</dd><dt>Coletor</dt><dd>{report.collectionAgent||'—'}</dd><dt>Responsável técnico</dt><dd>{report.technicianName||'—'}</dd></dl></Panel></div><Panel title="Resultados laboratoriais" subtitle={demo?'Valores fictícios; referências apenas ilustrativas.':undefined}><div className="table-wrap"><table><thead><tr><th>PARÂMETRO</th><th>RESULTADO</th><th>UNIDADE</th><th>REFERÊNCIA</th></tr></thead><tbody>{results.map((r,i)=><tr key={i}><td>{r.parameter}</td><td><strong>{r.result}</strong></td><td>{r.unit}</td><td>{r.reference}</td></tr>)}</tbody></table>{!results.length&&<Empty title="Resultados não disponíveis neste formato"/>}</div><div className="panel-note"><strong>Observações</strong><p>{report.notes||'Nenhuma observação registrada.'}</p></div></Panel><div className="detail-grid"><div id="pdf-assinado"><Panel title="Documento PDF"><AuthorizedReportPdf key={`${user?.laboratoryId}:${report.id}:${pdf}`} url={pdf} reportName={report.identification||report.id} demo={demo}/></Panel></div>{!demo&&report.originalPdfUrl&&<Panel title="PDF original privado"><AuthorizedReportPdf
 key={report.id+':original'} url={authorizedPdfUrl(report.originalPdfUrl)} reportName={(report.identification||report.id)+'-original'} demo={false}/></Panel>}
 <Panel title="Histórico de validação">{report.validationHistory?.length?<div className="history">{report.validationHistory.map((h,i)=><div key={i}><span className="online-dot"/><strong>{h.description}{h.reason && ' · '+h.reason}</strong><small>{date(h.date)}</small></div>)}</div>:<Empty title="Sem histórico disponível"/>}</Panel></div></>}</>}

function certificateDate(instant: string) {
 return new Intl.DateTimeFormat('pt-BR', {dateStyle:'short', timeStyle:'short'}).format(new Date(instant))
}
