import {nextReportAction} from '../services/dashboard'
import { EquipmentAlerts } from './EquipmentManagement'
import './dashboard.css'
import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {FileText,FileCheck2,Clock3,ShieldCheck,FlaskConical,Users,ArrowUpRight,Plus,ArrowRight,Download,CalendarDays,ChevronDown} from 'lucide-react'
import {Badge,Heading,Panel,MoreLink,usePaths,Notice,Status} from '../components/common'
import {useAuth} from '../context/AuthContext'
import {request} from '../services/api'
import {reportsService} from '../services/reports'
import type {Report} from '../types/report'
import {demoReports,date} from '../data/demo'
type Metrics = {
 byStage: {stage:string;count:number}[]
 overview: {
  timeZone:string;today:string;month:string;reception:number;analysis:number;collectionsToday:number;recollections:number
  bench:{unassigned:number;fill:number;review:number}
  publication:{ready:number;processing:number;failed:number}
  issuance:{month:string;count:number}[]; matrices:{id:string;name:string;count:number}[]
  activity:{id:string;kind:'RECEIVED'|'COLLECTION_COMPLETED'|'RECOLLECTION_OPENED'|'ISSUED';recordId:string;label:string;at:string}[]
 }
}
const activityTypes = {
 RECEIVED: {title:'Amostra recebida',url:'samples',icon:FlaskConical},
 COLLECTION_COMPLETED: {title:'Coleta concluída',url:'collection-routes',icon:CalendarDays},
 RECOLLECTION_OPENED: {title:'Recoleta aberta',url:'collection-routes',icon:Clock3},
 ISSUED: {title:'Laudo emitido',url:'reports',icon:FileCheck2},
}
const number = new Intl.NumberFormat('pt-BR')
const percent = new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:1})
const monthName = (month:string, style:'long'|'short'='long') => new Intl.DateTimeFormat('pt-BR',{
 timeZone:'UTC',month:style,...(style==='long'&&{year:'numeric'}),
}).format(new Date(month+'-01T00:00:00Z')).replace(/\.$/,'')
const colors = ['#298f80','#81accb','#b2cbdc','#dfebe9','#8f67b3','#db9e50','#548aa9','#7b9f64']

export default function Dashboard(){
 const {demo}=usePaths()
 const {user}=useAuth()
 return demo?<DemoDashboard/>:<LaboratoryDashboard key={JSON.stringify([user?.id,user?.laboratoryId])} laboratoryId={user?.laboratoryId||''}/>
}

function PeriodSelect({period,onChange}:{period:string;onChange:(value:string)=>void}){
 return <label className="period"><select aria-label="Período do gráfico" value={period} onChange={event=>onChange(event.target.value)}>
  <option value="6">Últimos 6 meses</option><option value="4">Últimos 4 meses</option>
 </select><ChevronDown size={12} aria-hidden="true"/></label>
}

function RecentReports({reports,base}:{reports:Report[];base:string}){
 const {user}=useAuth()
 return <Panel title="Laudos cadastrados recentemente" subtitle="Do cadastro mais recente ao mais antigo" action={<MoreLink to={base+'/reports'}>Ver todos</MoreLink>}>
  {reports.length===0?<p className="empty">Nenhum laudo neste laboratório.</p>:<div className="table-wrap dashboard-report-table" tabIndex={0} role="region" aria-label="Laudos cadastrados recentemente">
   <table><thead><tr><th>LAUDO / CLIENTE</th><th>AMOSTRA</th><th>SITUAÇÃO</th><th>PRÓXIMA AÇÃO</th></tr></thead>
    <tbody>{reports.map(report=><tr key={report.id}>
     <td><Link className="report-id" to={base+'/reports/'+report.id}>{report.identification||report.id}</Link>
      <small className="cell-sub">{report.customerName||'Cliente não informado'}</small></td>
     <td>{report.sampleType||'Não informado'}<small className="cell-sub">{date(report.createdAt)}</small></td>
     <td><Status value={report.status}/></td>
     <td><Link className="dashboard-action" to={base+'/reports/'+report.id}>{nextReportAction(report,user?.role==='ADMIN')||'Ver laudo'} <ArrowUpRight size={14}/></Link></td>
    </tr>)}</tbody>
   </table>
  </div>}
 </Panel>
}

function QueueRow({label,count,unit,to}:{label:string;count:number;unit:'amostra'|'ficha'|'laudo';to?:string}){
 return <div className="dashboard-queue-row">
  {to?<Link to={to}>{label}</Link>:<span>{label}</span>}
  <strong>{number.format(count)} {unit}{count===1?'':'s'}</strong>
 </div>
}

function LaboratoryDashboard({laboratoryId}:{laboratoryId:string}){
 const {base}=usePaths()
 const [summary,setSummary]=useState<{metrics:Metrics;reports:Report[]}>()
 const [error,setError]=useState('')
 const [retry,setRetry]=useState(0)
 const [period,setPeriod]=useState('6')
 useEffect(()=>{
  let active=true
  const controller=new AbortController()
  setError('')
  setSummary(undefined)
  const scope=laboratoryId?'?laboratoryId='+encodeURIComponent(laboratoryId):''
  Promise.all([request<Metrics>('/dashboard/metrics'+scope,{signal:controller.signal}),reportsService.list({page:1,perPage:4},laboratoryId)])
   .then(([metrics,page])=>{
    if(!metrics.overview?.bench||!metrics.overview.publication)throw new Error('Os indicadores detalhados estão indisponíveis nesta API.')
    if(active)setSummary({metrics,reports:page.reports})
   })
   .catch(error=>{if(active)setError(error instanceof Error?error.message:'Não foi possível carregar a visão geral.')})
  return()=>{active=false;controller.abort()}
 },[laboratoryId,retry])
 const overview=summary?.metrics.overview
 const month=overview?monthName(overview.month):''
 const stats=overview&&summary&&[
  {label:'Laudos emitidos no mês',value:overview.issuance.at(-1)?.count??0,detail:month,icon:FileCheck2,color:'teal',path:'/reports?status=ASSINADO'},
  {label:'Aguardando recebimento',value:overview.reception,detail:'Fila atual de amostras',icon:FlaskConical,color:'blue',path:'/samples?fila=recebimento'},
  {label:'Coletas programadas hoje',value:overview.collectionsToday,detail:date(overview.today),icon:CalendarDays,color:'teal',path:'/collection-routes?dia='+overview.today},
  {label:'Recoletas pendentes',value:overview.recollections,detail:'Amostras rejeitadas com recoleta em aberto',icon:ArrowRight,color:'amber',path:'/samples?fila=recoleta'},
 ]
 const series=overview?.issuance.slice(-Number(period))??[]
 const total=series.reduce((sum,item)=>sum+item.count,0)
 const step=Math.max(1,Math.ceil(Math.max(0,...series.map(item=>item.count))/4))
 const matrixTotal=overview?.matrices.reduce((sum,item)=>sum+item.count,0)??0
 let offset=0
 const matrixColors=overview?.matrices.map(({count},index)=>{
  const start=offset
  offset+=count/matrixTotal*100
  return colors[index%colors.length]+' '+start+'% '+offset+'%'
 }).join(',')
 return <>
  <EquipmentAlerts lab={laboratoryId}/>
  <Heading title="Visão geral" description="Para usar a bancada, abra uma OS em Novo atendimento. Vincule as amostras e crie o laudo pela matriz na própria OS."
   action={<div className="stock-actions"><Link className="button primary" to={base+'/service-orders/new'}><Plus size={18}/>Novo atendimento</Link>
    <Link className="button" to={base+'/reports/new'}>Laudo avulso ou importar PDF</Link></div>}/>
  {error?<Panel title="Indicadores indisponíveis"><p role="alert">{error}</p>
    <button className="button" onClick={()=>setRetry(value=>value+1)}>Tentar novamente</button>
   </Panel>:!overview||!stats||!summary?<p role="status">Carregando indicadores…</p>:<>
   <div className="overview-title"><strong>Resumo do laboratório</strong><span><CalendarDays size={14}/> {month} · horário de Brasília</span></div>
   <div className="metrics dashboard-metrics">
    {stats.map(({label,value,detail,icon:Icon,color,path})=><Link className="metric dashboard-metric-link" key={label} to={base+path}>
     <div className="metric-top"><span className={'metric-icon '+color}><Icon size={19}/></span><ArrowUpRight size={15}/></div>
     <span className="metric-label">{label}</span><strong>{number.format(value)}</strong><small>{detail}</small>
    </Link>)}
   </div>
   <div className="dashboard-queues">
    <Panel title="Bancada" subtitle="Amostras aceitas de água, efluentes e solo · todas as OS" action={<MoreLink to={base+'/service-orders'}>Ver OS</MoreLink>}>
     <QueueRow label="Sem ensaio atribuído" count={overview.bench.unassigned} unit="amostra"/>
     <QueueRow label="Fichas a preencher ou corrigir" count={overview.bench.fill} unit="ficha"/>
     <QueueRow label="Resultados a revisar" count={overview.bench.review} unit="ficha"/>
     <Link className="dashboard-note" to={base+'/samples?fila=analise'}>Análise simples iniciada sem resultado · {number.format(overview.analysis)} {overview.analysis===1?'amostra':'amostras'}</Link>
    </Panel>
    <Panel title="Fila de laudos" subtitle="A emissão e a assinatura são feitas juntas" action={<MoreLink to={base+'/reports'}>Ver laudos</MoreLink>}>
     <QueueRow label="Aguardando validação" count={summary.metrics.byStage.find(item=>item.stage==='AWAITING_VALIDATION')?.count??0} unit="laudo" to={base+'/reports?status=AGUARDANDO_VALIDACAO'}/>
     <QueueRow label="Aguardando emissão e assinatura" count={overview.publication.ready} unit="laudo"/>
     <QueueRow label="Emissão em andamento" count={overview.publication.processing} unit="laudo"/>
     <QueueRow label="Falha na emissão" count={overview.publication.failed} unit="laudo"/>
     <Link className="dashboard-note" to={base+'/reports?status=VALIDADO'}>Ver todos os validados</Link>
    </Panel>
   </div>
   <div className="dashboard-charts">
    <Panel title="Emissão de laudos" subtitle="Versões efetivamente emitidas" action={<PeriodSelect period={period} onChange={setPeriod}/>}>
     <div className="chart-legend"><span className="legend-dot"/> Versões emitidas</div>
     <div className="bar-chart dashboard-real-bars">
      <div className="chart-scale" aria-hidden="true">{[4,3,2,1,0].map(level=><span key={level}>{number.format(step*level)}</span>)}</div>
      <div className="chart-plot">
       <div className="grid-lines" aria-hidden="true">{[1,2,3,4,5].map(level=><div key={level}/>)}</div>
       <div className="bars">{series.map(item=><div className="bar-col" key={item.month} aria-label={monthName(item.month)+': '+number.format(item.count)+' versões emitidas'}>
        <div className={'bar '+(item.month===overview.month?'current':'')} style={{height:item.count/(step*4)*100+'%'}}>
         <span>{number.format(item.count)}</span>
        </div><small>{monthName(item.month,'short')}</small>
       </div>)}</div>
      </div>
     </div>
     <div className="chart-footer"><span>Total no período</span><strong>{number.format(total)} <small>versões</small></strong></div>
    </Panel>
    <Panel title="Amostras por matriz" subtitle={'Recebimentos registrados em '+month}>
     {matrixTotal===0?<p className="empty">Nenhuma amostra recebida neste mês.</p>:<>
      <div className="donut-wrap"><div className="donut" style={{background:'conic-gradient('+matrixColors+')'}} role="img"
       aria-label={number.format(matrixTotal)+' amostras recebidas. Valores detalhados na legenda.'}>
       <div><strong>{number.format(matrixTotal)}</strong><span>amostras recebidas</span></div>
      </div></div>
      <div className="donut-legend">{overview.matrices.map((item,index)=><div key={item.id}>
       <span><i className="legend-dot" style={{backgroundColor:colors[index%colors.length]}}/>{item.name}</span>
       <strong>{number.format(item.count)} de {number.format(matrixTotal)} · {percent.format(item.count/matrixTotal)}</strong>
      </div>)}</div>
     </>}
    </Panel>
   </div>
   <div className="dashboard-bottom">
    <RecentReports reports={summary.reports} base={base}/>
    <Panel title="Atividade recente">
     {overview.activity.length===0?<p className="empty">Nenhuma atividade registrada.</p>:<div className="activity-list">
      {overview.activity.map(event=>{
       const {title,url,icon:Icon}=activityTypes[event.kind]
       return <div className="activity" key={event.kind+':'+event.id}>
        <span><Icon size={16} aria-hidden="true"/></span>
        <div><strong>{title}</strong><p><Link to={base+'/'+url+'/'+encodeURIComponent(event.recordId)}>{event.label}</Link></p>
         <small><time dateTime={event.at}>{new Date(event.at).toLocaleString('pt-BR',{timeZone:overview.timeZone,dateStyle:'short',timeStyle:'short'})}</time></small>
        </div>
       </div>
      })}
     </div>}
    </Panel>
   </div>
  </>}
 </>
}
function DemoDashboard(){const {base,demo}=usePaths();const [period,setPeriod]=useState('6');const stats=[{label:'Total de laudos emitidos',value:'1.248',detail:'Histórico de documentos',icon:FileText,color:'teal'},{label:'Emitidos neste mês',value:'148',detail:'Outubro de 2026',icon:FileCheck2,color:'blue'},{label:'Aguardando validação',value:'12',detail:'Prontos para conferência',icon:Clock3,color:'amber'},{label:'Laudos assinados',value:'1.186',detail:'Documentos finalizados',icon:ShieldCheck,color:'teal'},{label:'Amostras em andamento',value:'28',detail:'Em análise no laboratório',icon:FlaskConical,color:'purple'},{label:'Clientes cadastrados',value:'86',detail:'Relacionamentos ativos',icon:Users,color:'blue'}];const months=period==='6'?['Mai','Jun','Jul','Ago','Set','Out']:['Jul','Ago','Set','Out'];const values=period==='6'?[82,105,90,123,114,148]:[90,123,114,148];return <><Heading eyebrow="SEU LABORATÓRIO, EM PERSPECTIVA" title="Visão geral" description="Tudo o que você precisa para acompanhar a rotina do laboratório." action={<><button className="button" onClick={()=>{const csv='Mês;Laudos (DEMONSTRAÇÃO)\n'+months.map((m,i)=>m+';'+values[i]).join('\n');const url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='iakilab-demonstracao.csv';a.click();URL.revokeObjectURL(url)}} disabled={!demo}><Download size={16}/>Exportar resumo</button><Link className="button primary" to={base+'/reports/new'}><Plus size={18}/>Novo laudo</Link></>}/><div className="overview-title"><div><span className="online-dot"/>Resumo do laboratório <Badge tone="demo">{demo?'DADOS DEMONSTRATIVOS':'INTEGRAÇÃO PENDENTE'}</Badge></div><span><CalendarDays size={14}/> Outubro de 2026</span></div><div className="metrics">{stats.map(({label,value,detail,icon:Icon,color})=><div className="metric" key={label}><div className="metric-top"><span className={'metric-icon '+color}><Icon size={19}/></span><ArrowUpRight size={15}/></div><span className="metric-label">{label}</span><strong>{demo?value:'—'}</strong><small>{demo?detail:'Aguardando endpoint de indicadores'}</small></div>)}</div><div className="dashboard-charts"><Panel title="Emissão de laudos" subtitle="Acompanhe a evolução dos documentos emitidos" action={<PeriodSelect period={period} onChange={setPeriod}/>}><div className="chart-legend"><span className="legend-dot"/> Laudos emitidos <Badge tone="demo">DEMONSTRAÇÃO</Badge></div>{demo?<div className="bar-chart"><div className="chart-scale">{[160,120,80,40,0].map(v=><span key={v}>{v}</span>)}</div><div className="chart-plot"><div className="grid-lines">{[1,2,3,4,5].map(v=><div key={v}/>)}</div><div className="bars">{months.map((m,i)=><div className="bar-col" key={m}><div className={'bar '+(m==='Out'?'current':'')} style={{height:`${values[i]/160*100}%`}} title={`${m}: ${values[i]} laudos demonstrativos`}><span>{values[i]}</span></div><small>{m}</small></div>)}</div></div></div>:<div className="empty">Aguardando indicadores reais.</div>}<div className="chart-footer"><span>Volume no período</span><strong>{demo?values.reduce((a,b)=>a+b,0):'—'} <small>laudos demonstrativos</small></strong></div></Panel><Panel title="Tipos de análise" subtitle="Distribuição das amostras no mês"><div className="donut-wrap"><div className="donut" role="img" aria-label="Demonstração: Água potável 48%, efluentes 26%, água subterrânea 18%, solo 8%"><div><strong>{demo?'148':'—'}</strong><span>laudos no mês</span></div></div><Badge tone="demo">DEMONSTRAÇÃO</Badge></div><div className="donut-legend">{[['Água potável','48%','teal'],['Efluentes','26%','blue'],['Água subterrânea','18%','light-blue'],['Solo','8%','pale']].map(([name,value,color])=><div key={name}><span><i className={'legend-dot '+color}/>{name}</span><strong>{demo?value:'—'}</strong></div>)}</div></Panel></div><div className="dashboard-bottom"><RecentReports reports={demoReports.slice(0,4)} base={base}/><Panel title="Atividade recente" subtitle="A rotina do laboratório em movimento"><div className="activity-list">{[['Laudo finalizado','LM-2026-0148 · Estância das Palmeiras','Há 20 minutos',ShieldCheck],['Amostra recebida','AM-2026-0089 · Água potável','Há 45 minutos',FlaskConical],['Aguardando conferência','LM-2026-0147 · Águas do Cerrado','Há 1 hora',Clock3]].map(([title,desc,time,Icon])=>{const I=Icon as typeof ShieldCheck;return <div className="activity" key={title as string}><span><I size={16}/></span><div><strong>{title as string}</strong><p>{desc as string}</p><small>{time as string} · demonstração</small></div></div>})}</div></Panel></div><div className="quick-banner"><div className="quick-icon"><FileText size={25}/></div><div><h3>Da amostra ao laudo. Tudo conectado.</h3><p>Uma rotina mais organizada começa com informações no lugar certo.</p></div><Link className="button" to="/consulta">Consultar um laudo <ArrowRight size={16}/></Link></div>{!demo&&<Notice>Indicadores e atividades aguardam endpoints autenticados. Nenhum total foi inferido a partir de uma página de resultados.</Notice>}</>}
