import { useEffect, useState } from 'react'
import { Link, useLocation, useOutletContext, useParams, useSearchParams } from 'react-router-dom'
import { Heading, Panel, SearchBox, usePaths } from '../components/common'
import { SoilAnalysis } from '../components/SoilAnalysis'
import { PigmentAnalysis } from '../components/PigmentAnalysis'
import { useAuth } from '../context/AuthContext'
import { date } from '../data/demo'
import { analysisLabels, analysisPaths, analysisStages, analysisWorklists, type AnalysisAvailability, type AnalysisKind,
 type AnalysisRow } from '../services/analysis-worklists'
import { pigmentAnalysisService, type PigmentSample } from '../services/pigment-analysis'
import { ordersService, type ServiceOrderSummary } from '../services/service-orders'
import './laboratory-worklists.css'

export type AnalysisAccess = { values?: AnalysisAvailability; error?: string }
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Não foi possível consultar a rotina.'

export function AnalysisWorkPage({ kind, view = 'list' }: { kind: AnalysisKind; view?: 'list' | 'sample' | 'batch' }) {
 const access = useOutletContext<AnalysisAccess>()
 const { base } = usePaths()
 const { user } = useAuth()
 const path = base + analysisPaths[kind]
 if (!access?.values?.[kind]) return <>
  <Heading title={analysisLabels[kind]}/>
  {access?.error ? <p role="alert" className="error">{access.error}</p>
   : access?.values ? <p role="alert">Esta ficha não está habilitada para o laboratório.</p>
   : <p role="status">Verificando a disponibilidade da ficha…</p>}
 </>
 const lab = user?.laboratoryId
 if (view === 'sample') return <AnalysisSample key={kind} kind={kind} path={path} lab={lab}/>
 if (view === 'batch') return <PigmentBatch path={path} lab={lab}/>
 return <AnalysisList key={kind} kind={kind} path={path} lab={lab}/>
}

function AnalysisList({ kind, path, lab }: { kind: AnalysisKind; path: string; lab?: string }) {
 const [params, setParams] = useSearchParams()
 const search = params.get('busca') ?? ''
 const filter = params.get('situacao') ?? ''
 const page = Number(params.get('pagina') ?? 1)
 const [data, setData] = useState<{ rows: AnalysisRow[]; hasNext: boolean }>()
 const [error, setError] = useState('')
 const [retry, setRetry] = useState(0)
 const queryKey = params.toString()

 useEffect(() => {
  const abort = new AbortController()
  setData(undefined)
  setError('')
  const timer = window.setTimeout(() => {
   const filters = { page: String(page), ...(search.trim() ? { search: search.trim() } : {}), ...(filter ? { stage: filter } : {}) }
   analysisWorklists.list(kind, lab, filters, abort.signal).then(result => {
    if (!abort.signal.aborted) setData(result)
   }).catch(error => { if (!abort.signal.aborted) setError(errorText(error)) })
  }, 180)
  return () => { abort.abort(); window.clearTimeout(timer) }
 }, [kind, lab, search, filter, page, retry])

 function change(name: string, value: string) {
  const next = new URLSearchParams(params)
  if (name !== 'pagina') next.delete('pagina')
  if (value) next.set(name, value)
  else next.delete(name)
  setParams(next, { replace: name !== 'pagina' })
 }
 return <>
  <Heading title={analysisLabels[kind]} description="Selecione uma amostra para lançar resultados ou consultar a ficha."
   action={kind === 'pigments' && <Link to={path + '/batch'} className="button primary">Lançar em lote</Link>}/>
  <Panel title="Amostras">
   <div className="laboratory-worklist-controls">
    <SearchBox value={search} onChange={value => change('busca', value)} placeholder="Código da amostra ou da OS"/>
    <label className="field">Situação da ficha<select value={filter} onChange={event => change('situacao', event.target.value)}>
     <option value="">Todas</option>
     {Object.entries(analysisStages).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
    </select></label>
   </div>
   {error ? <><p className="error" role="alert">{error}</p><button type="button" className="button" onClick={() => setRetry(n => n + 1)}>Tentar novamente</button></>
    : !data ? <p role="status">Carregando amostras…</p>
    : !data.rows.length ? <p>Nenhuma amostra elegível para os filtros selecionados.</p>
    : <div className="table-wrap"><table>
     <thead><tr><th>Amostra</th><th>OS</th><th>Coleta</th><th>Situação da ficha</th><th>Ação</th></tr></thead>
     <tbody>{data.rows.map(row => <tr key={row.id}>
      <th scope="row">{row.identification}</th><td>{row.orderNumber ?? '—'}</td>
      <td>{date(row.collectedAt)}</td><td>{analysisStages[row.stage ?? 'UNSTARTED']}</td>
      <td><Link className="button small" to={path + '/' + row.id} state={{ worklistQuery: queryKey }}>
       {row.stage ? 'Abrir ficha' : 'Lançar análise'}
      </Link></td>
     </tr>)}</tbody>
    </table></div>}
   {(page > 1 || data?.hasNext) && <div className="laboratory-worklist-controls">
    <button type="button" className="button" disabled={page <= 1} onClick={() => change('pagina', String(page - 1))}>Anterior</button>
    <span>Página {page}</span>
    <button type="button" className="button" disabled={!data?.hasNext} onClick={() => change('pagina', String(page + 1))}>Próxima</button>
   </div>}
  </Panel>
 </>
}

function AnalysisSample({ kind, path, lab }: { kind: AnalysisKind; path: string; lab?: string }) {
 const { sampleId } = useParams()
 return sampleId && <AnalysisSampleContent key={sampleId} id={sampleId} kind={kind} path={path} lab={lab}/>
}

function AnalysisSampleContent({ kind, path, lab, id }: { kind: AnalysisKind; path: string; lab?: string; id: string }) {
 const [row, setRow] = useState<AnalysisRow>()
 const [error, setError] = useState('')
 const { base } = usePaths()
 const { state } = useLocation()
 const returnPath = typeof state?.worklistQuery === 'string' && state.worklistQuery ? path + '?' + state.worklistQuery : path
 useEffect(() => {
  const abort = new AbortController()
  analysisWorklists.list(kind, lab, { sampleId: id }, abort.signal).then(result => {
   if (abort.signal.aborted) return
   if (result.rows[0]) setRow(result.rows[0])
   else setError('Amostra indisponível para esta ficha.')
  }).catch(error => { if (!abort.signal.aborted) setError(errorText(error)) })
  return () => abort.abort()
 }, [id, kind, lab])

 return <>
  <Link className="back-link" to={returnPath}>Voltar à lista de análises</Link>
  <Heading title={row?.identification ?? analysisLabels[kind]} description={row?.orderNumber ? 'OS ' + row.orderNumber : undefined}
   action={row && <Link className="button" to={base + '/samples/' + id}>Abrir detalhe da amostra</Link>}/>
  {error ? <p role="alert" className="error">{error}</p> : !row ? <p role="status">Carregando amostra…</p>
   : kind === 'soil' ? <SoilAnalysis sampleId={id} laboratoryId={lab}/>
   : <PigmentAnalysis sample={row} laboratoryId={lab}/>}
 </>
}

function PigmentBatch({ path, lab }: { path: string; lab?: string }) {
 const [orders, setOrders] = useState<ServiceOrderSummary[]>()
 const [order, setOrder] = useState('')
 const [samples, setSamples] = useState<PigmentSample[]>()
 const [selected, setSelected] = useState<string[]>([])
 const [opened, setOpened] = useState(false)
 const [error, setError] = useState('')
 useEffect(() => {
  let active = true
  ordersService.list(lab).then(rows => { if (active) setOrders(rows) })
   .catch(error => { if (active) setError(errorText(error)) })
  return () => { active = false }
 }, [lab])
 useEffect(() => {
  if (!order) return
  let active = true
  pigmentAnalysisService(lab).order(order).then(view => {
   if (!active) return
   if (view.enabled) setSamples(view.samples)
   else setError('Esta ficha não está habilitada para o laboratório.')
  }).catch(error => { if (active) setError(errorText(error)) })
  return () => { active = false }
 }, [lab, order])

 return <>
  <Link className="back-link" to={path}>Voltar à lista de análises</Link>
  <Heading title="Lançar clorofila e feofitina em lote"
   description={opened ? 'OS ' + orders?.find(row => row.id === order)?.number : 'Escolha a OS e as amostras para a grade.'}/>
  {error && <p role="alert" className="error">{error}</p>}
  {opened ? <PigmentAnalysis orderId={order} sampleIds={selected} laboratoryId={lab} samplePath={id => path + '/' + id}/> :
   <Panel title="Seleção de amostras">
    {!orders && !error && <p role="status">Carregando ordens de serviço…</p>}
    {orders && !orders.length && <p>Nenhuma ordem de serviço cadastrada.</p>}
    {!!orders?.length && <label className="field">Ordem de serviço<select value={order} onChange={event => {
     setSamples(undefined); setSelected([]); setError(''); setOrder(event.target.value)
    }}>
     <option value="">Selecione</option>
     {orders.map(row => <option key={row.id} value={row.id}>OS {row.number} · {row.client?.name ?? row.internalUnit ?? 'Sem cliente'}</option>)}
    </select></label>}
    {order && !samples && !error && <p role="status">Carregando amostras elegíveis…</p>}
    {samples?.length === 0 && <p>Nenhuma amostra de água coletada vinculada à OS.</p>}
    {!!samples?.length && <fieldset className="laboratory-sample-selection">
     <legend>Amostras da OS</legend>
     <button type="button" className="button small" onClick={() => setSelected(selected.length === samples.length ? [] : samples.map(row => row.id))}>
      {selected.length === samples.length ? 'Limpar seleção' : 'Selecionar todas'}
     </button>
     {samples.map(sample => <label key={sample.id}>
      <input type="checkbox" checked={selected.includes(sample.id)} onChange={event =>
       setSelected(current => event.target.checked ? [...current, sample.id] : current.filter(id => id !== sample.id))}/>
      {sample.identification}{sample.collectionPoint ? ' · ' + sample.collectionPoint : ''}
     </label>)}
    </fieldset>}
    {samples && samples.length > 0 && <button type="button" className="button primary" disabled={!selected.length} onClick={() => setOpened(true)}>
     Abrir grade ({selected.length})
    </button>}
   </Panel>}
 </>
}
