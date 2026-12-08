import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import './pigment-analysis.css'
import { Panel } from './common'
import { ApiError } from '../services/api'
import {
 pigmentAnalysisService, pigmentReadings, revisionOf, type PigmentSample,
 type PigmentBatchResult, type PigmentCalculation, type PigmentEntries
} from '../services/pigment-analysis'

type Mode = { sample: Omit<PigmentSample, 'sheet'>; orderId?: never; samplePath?: never; sampleIds?: never }
 | { orderId: string; samplePath: (id: string) => string; sampleIds?: string[]; sample?: never }
type Column = PigmentSample & { inputs: PigmentEntries; dirty: boolean; newRevision?: boolean; feedback?: string }
type Field = { key: string; label: string; get: (input: PigmentEntries) => string | null | undefined;
 set: (input: PigmentEntries, value: string | null) => PigmentEntries; diluted?: boolean }
const title = 'Clorofila a e feofitina a'
const stageLabels = { DRAFT: 'Rascunho', RETURNED: 'Devolvida', IN_REVIEW: 'Em revisão', APPROVED: 'Aprovada' }
const fields: Field[] = [
 { key: 'volumeMl', label: 'Volume filtrado (mL)', get: input => input.volumeMl,
  set: (input, value) => ({ ...input, volumeMl: value }) },
 ...pigmentReadings.map(([key, label]): Field => ({
  key, label, get: input => input.original[key],
  set: (input, value) => ({ ...input, original: { ...input.original, [key]: value } }),
 })),
 { key: 'factor', label: 'Fator de diluição executado', diluted: true, get: input => input.dilution?.factor,
  set: (input, value) => ({ ...input, dilution: input.dilution && { ...input.dilution, factor: value } }) },
 ...pigmentReadings.map(([key, label]): Field => ({
  key: 'dilution.' + key, label: label + ' após diluição', diluted: true,
  get: input => input.dilution?.readings[key],
  set: (input, value) => ({ ...input, dilution: input.dilution && {
   ...input.dilution, readings: { ...input.dilution.readings, [key]: value },
  } }),
 })),
]
const messages: Record<string, string> = {
 PIGMENT_VOLUME_POSITIVE: 'O volume filtrado deve ser maior que zero.',
 PIGMENT_DILUTION_FACTOR: 'O fator de diluição executado deve ser maior que 1.',
 PIGMENT_INVALID_ENTRIES: 'Confira os campos decimais e o fator de diluição.',
 PIGMENT_REVISION_CONFLICT: 'A ficha mudou. Recarregue os dados salvos antes de tentar novamente.',
 PIGMENT_DUPLICATE_SAMPLE: 'A amostra foi enviada mais de uma vez.',
 RECORD_NOT_FOUND: 'A amostra está indisponível ou não pertence a esta OS.',
}
const occurrences: Record<string, string> = {
 BEFORE_664_CLAMPED: 'A leitura de 664 nm negativa foi limitada a zero na correção.',
 A_NON_POSITIVE: 'A ≤ 0. A clorofila reportável é zero na referência.',
 D_NON_POSITIVE: 'D ≤ 0. A clorofila reportável é zero na referência.',
 CHLOROPHYLL_NEGATIVE: 'Clorofila bruta negativa. A referência aplica limite zero.',
 PHEOPHYTIN_NEGATIVE: 'Feofitina bruta negativa. A referência aplica limite zero.',
}

function newColumn(sample: PigmentSample): Column {
 return { ...sample, inputs: sample.sheet?.calculation.entries ?? { original: {} }, dirty: false }
}
function show(value: string | null | undefined) {
 return value?.replace('.', ',') ?? '—'
}
function localError(inputs: PigmentEntries) {
 for (const field of fields) {
  const value = field.get(inputs)
  if (value && !/^-?\d{1,9}(\.\d{1,12})?$/.test(value)) return 'Confira o decimal de ' + field.label + '.'
 }
 if (inputs.volumeMl && Number(inputs.volumeMl) <= 0) return messages.PIGMENT_VOLUME_POSITIVE
 if (inputs.dilution?.factor && Number(inputs.dilution.factor) <= 1) return messages.PIGMENT_DILUTION_FACTOR
 return ''
}
function canEdit(column: Column) {
 return column.sheet?.stage !== 'IN_REVIEW' && (column.sheet?.stage !== 'APPROVED' || column.newRevision)
}

export function PigmentAnalysis({ laboratoryId, onApproved, ...mode }: Mode & { laboratoryId?: string; onApproved?: () => void }) {
 const api = useMemo(() => pigmentAnalysisService(laboratoryId), [laboratoryId])
 const { sample, orderId, samplePath, sampleIds } = mode
 const [columns, setColumns] = useState<Column[]>([])
 const [enabled, setEnabled] = useState(false)
 const [canReview, setCanReview] = useState(false)
 const [approved, setApproved] = useState<number>()
 const [previews, setPreviews] = useState<Record<string, PigmentCalculation>>({})
 const [previewErrors, setPreviewErrors] = useState<Record<string, string>>({})
 const [busy, setBusy] = useState(false)
 const [error, setError] = useState('')
 const [status, setStatus] = useState('')
 const [note, setNote] = useState('')
 const [reload, setReload] = useState(0)
 const [pdf, setPdf] = useState<{ blob: Blob; version: number }>()
 const [pdfUrl, setPdfUrl] = useState('')

 useEffect(() => {
  let current = true
  setError('')
  if (orderId) {
   api.order(orderId).then(view => {
    if (!current) return
    setEnabled(view.enabled)
    setColumns(view.enabled ? view.samples.filter(row => !sampleIds || sampleIds.includes(row.id)).map(newColumn) : [])
   }).catch(error => { if (current) setError(error.message) })
  } else if (sample) {
   api.sample(sample.id).then(view => {
    if (!current) return
    setEnabled(view.enabled)
    if (!view.enabled) return
    setColumns([newColumn({ ...sample, sheet: view.current })])
    setApproved(view.approvedVersion)
    setCanReview(view.canReview)
   }).catch(error => { if (current) setError(error.message) })
  }
  return () => { current = false }
 }, [api, orderId, sample, sampleIds, reload])

 useEffect(() => {
  const controller = new AbortController()
  setPreviews({})
  setPreviewErrors({})
  const timer = window.setTimeout(() => {
   for (const column of columns) {
    if (!column.dirty || localError(column.inputs)) continue
    api.preview(column.id, column.inputs, controller.signal).then(result => {
     if (!controller.signal.aborted) setPreviews(previous => ({ ...previous, [column.id]: result }))
    }).catch(error => {
     if (!controller.signal.aborted) setPreviewErrors(previous => ({ ...previous, [column.id]: error.message }))
    })
   }
  }, 300)
  return () => { controller.abort(); window.clearTimeout(timer) }
 }, [api, columns])

 useEffect(() => {
  if (!pdf) return
  const url = URL.createObjectURL(pdf.blob)
  setPdfUrl(url)
  return () => URL.revokeObjectURL(url)
 }, [pdf])

 function edit(id: string, update: (input: PigmentEntries) => PigmentEntries) {
  setStatus('')
  setColumns(previous => previous.map(column => column.id === id
   ? { ...column, inputs: update(column.inputs), dirty: true, feedback: undefined } : column))
 }

 async function run(task: () => Promise<void>) {
  setBusy(true)
  setError('')
  setStatus('')
  try { await task() }
  catch (error) {
   setError(error instanceof ApiError && error.status === 409 ? messages.PIGMENT_REVISION_CONFLICT
    : error instanceof Error ? error.message : 'Falha ao atualizar a ficha.')
  } finally { setBusy(false) }
 }

 function applyBatch(results: PigmentBatchResult[]) {
  const byId = new Map(results.map(result => [result.sampleId, result]))
  setColumns(previous => previous.map(column => {
   const result = byId.get(column.id)
   if (!result) return column
   return result.saved ? { ...newColumn({ ...column, sheet: result.sheet }), newRevision: false, feedback: 'Rascunho salvo.' }
    : { ...column, feedback: messages[result.code] ?? 'Não foi possível salvar esta ficha.' }
  }))
 }

 function saveBatch() {
  if (!orderId) return
  void run(async () => {
   const edited = columns.filter(column => column.dirty && canEdit(column))
   let saved = 0
   let failed = 0
   for (let start = 0; start < edited.length; start += 100) {
    const rows = edited.slice(start, start + 100).map(column => ({
     sampleId: column.id, expected: revisionOf(column.sheet), entries: column.inputs,
    }))
    const { results } = await api.batch(orderId, rows)
    applyBatch(results)
    saved += results.filter(result => result.saved).length
    failed += results.filter(result => !result.saved).length
    setStatus(`Rascunhos salvos: ${saved}. Amostras com erro: ${failed}.`)
   }
  })
 }

 function change(column: Column, action: 'save' | 'submit' | 'return' | 'approve') {
  void run(async () => {
   const sheet = await api.change(column.id, action, column.sheet,
    action === 'save' ? { entries: column.inputs } : action === 'return' ? { note } : {})
   setColumns([{ ...newColumn({ ...column, sheet }), newRevision: false }])
   setNote('')
   if (action === 'approve') {
    setApproved(sheet.version)
    onApproved?.()
   }
   setStatus({ save: 'Rascunho salvo.', submit: 'Ficha encaminhada para revisão.',
    return: 'Ficha devolvida.', approve: 'Ficha aprovada para homologação.' }[action])
  })
 }

 if (!enabled) return error ? <p className="error" role="alert">{error}</p> : null
 const column = columns[0]
 const isBatch = Boolean(orderId)
 const computed = (column: Column) => column.dirty ? previews[column.id] : column.sheet?.calculation
 return <Panel title={title}>
  <p>Homologação · faixa de referência de 0,1 a 1,0 para 664 nm antes.</p>
  {!columns.length ? <p>Nenhuma amostra de água coletada vinculada à OS.</p> : <>
   <div className="table-wrap pigment-grid"><table>
    <thead><tr><th scope="col">Campo</th>{columns.map(column => <th scope="col" key={column.id}>
     {samplePath ? <Link to={samplePath(column.id)} state={{ fromServiceOrder: true }}>{column.identification}</Link> : column.identification}
     {column.collectedAt && <div>{new Date(column.collectedAt).toLocaleDateString('pt-BR')}</div>}
     {(column.collectionPoint || column.origin) && <div>{column.collectionPoint || column.origin}</div>}
     <div>{column.sheet ? stageLabels[column.sheet.stage] + ' · v' + column.sheet.version : 'Nova ficha'}</div>
    </th>)}</tr></thead>
    <tbody>
     {fields.map((field) => <tr key={field.key}>
      <th scope="row">{field.label}</th>
      {columns.map(column => <td key={column.id}>
       {field.key === 'factor' && <label>
        <input type="checkbox" checked={!!column.inputs.dilution} disabled={busy || !canEdit(column)}
         onChange={event => edit(column.id, input => ({ ...input, dilution: event.target.checked ? { readings: {} } : null }))}/>
        Diluição executada
       </label>}
       {(!field.diluted || column.inputs.dilution) && <input aria-label={field.label + ' · ' + column.identification}
        data-sample-id={column.id}
        onKeyDown={event => {
         if (event.key !== 'Enter') return
         event.preventDefault()
         const input = event.currentTarget
         const cells = Array.from(input.closest('table')?.querySelectorAll<HTMLInputElement>(
          'input[data-sample-id]:enabled',
         ) ?? []).filter(cell => cell.dataset.sampleId === column.id)
         cells[cells.indexOf(input) + (event.shiftKey ? -1 : 1)]?.focus()
        }}
        inputMode="decimal" disabled={busy || !canEdit(column)} value={show(field.get(column.inputs)).replace(/^—$/, '')}
        onChange={event => edit(column.id, input => field.set(input, event.target.value.trim().replace(',', '.') || null))}/>}
      </td>)}
     </tr>)}
     <tr><th scope="row">A / D corrigidos</th>{columns.map(column => <td key={column.id}>
      {show(computed(column)?.corrected.a)} / {show(computed(column)?.corrected.d)}
     </td>)}</tr>
     <tr><th scope="row">DF usado</th>{columns.map(column => <td key={column.id}>{show(computed(column)?.dilutionFactor)}</td>)}</tr>
     <tr><th scope="row">Clorofila a (µg/L)</th>{columns.map(column => <td key={column.id}>{computed(column)?.chlorophyll.display ?? '—'}</td>)}</tr>
     <tr><th scope="row">Feofitina a (µg/L)</th>{columns.map(column => <td key={column.id}>{computed(column)?.pheophytin.display ?? '—'}</td>)}</tr>
     <tr><th scope="row">Conferência</th>{columns.map(column => <td key={column.id}>
      <CalculationDetails calculation={computed(column)}/>
      {column.feedback && <p role="status">{column.feedback}</p>}
      {(localError(column.inputs) || previewErrors[column.id]) &&
       <p className="error" role="alert">{localError(column.inputs) || previewErrors[column.id]}</p>}
      {column.dirty && !computed(column) && !localError(column.inputs) && !previewErrors[column.id] && <span>Calculando…</span>}
      {column.sheet?.reviewNote && <p>Devolução · {column.sheet.reviewNote}</p>}
      {column.sheet?.stage === 'APPROVED' && !column.newRevision &&
       <button className="button" disabled={busy} onClick={() => setColumns(previous => previous.map(item =>
        item.id === column.id ? { ...item, newRevision: true, feedback: undefined } : item))}>Iniciar nova revisão</button>}
     </td>)}</tr>
    </tbody>
   </table></div>
   {isBatch ? <button className="button primary" disabled={busy || !columns.some(column => column.dirty && canEdit(column))}
    onClick={saveBatch}>Salvar rascunhos da OS</button> : column && <>
    {canEdit(column) && <button className="button primary" disabled={busy || !!localError(column.inputs)}
     onClick={() => change(column, 'save')}>Salvar rascunho</button>}
    {(column.sheet?.stage === 'DRAFT' || column.sheet?.stage === 'RETURNED') &&
     <button className="button" disabled={busy || column.dirty || !!column.sheet.calculation.missing.length}
      onClick={() => change(column, 'submit')}>Encaminhar para revisão</button>}
    {column.sheet?.stage === 'IN_REVIEW' && canReview && <>
     <button className="button primary" disabled={busy} onClick={() => change(column, 'approve')}>Aprovar ficha</button>
     <label className="field">Motivo da devolução<textarea maxLength={2000} value={note} disabled={busy}
      onChange={event => setNote(event.target.value)}/></label>
     <button className="button" disabled={busy || !note.trim()} onClick={() => change(column, 'return')}>Devolver ficha</button>
    </>}
    {approved && <button className="button" disabled={busy} onClick={() => void run(async () =>
     setPdf({ blob: await api.pdf(column.id, approved), version: approved }))}>Conferir prévia do laudo · ficha v{approved}</button>}
    {pdf && pdfUrl && <div className="local-pdf-view">
     <iframe title={'Prévia de clorofila e feofitina · ficha v' + pdf.version} src={pdfUrl}/>
     <a href={pdfUrl} target="_blank" rel="noreferrer">Abrir prévia em outra aba</a>
    </div>}
   </>}
  </>}
  {busy && <p role="status">Processando…</p>}
  {status && <p role="status">{status}</p>}
  {error && <p className="error" role="alert">{error}</p>}
  <button className="button" disabled={busy}
   onClick={() => {
    if (columns.some(column => column.dirty) && !window.confirm('Descartar as alterações locais e recarregar as fichas salvas?')) return
    setStatus('')
    setReload(value => value + 1)
   }}>Recarregar dados salvos</button>
 </Panel>
}

function CalculationDetails({ calculation }: { calculation?: PigmentCalculation }) {
 if (!calculation) return null
 const { method } = calculation
 const missing = calculation.missing.map(key => {
  if (key === 'volumeMl') return 'volume filtrado'
  if (key === 'dilution.factor') return 'fator de diluição'
  const [source, reading] = key.split('.')
  const label = pigmentReadings.find(([name]) => name === reading)?.[1] ?? reading
  return source === 'dilution' ? label + ' após diluição' : label
 })
 return <>
  {!!missing.length && <p>Pendente · {missing.join(', ')}</p>}
  {calculation.alerts.map(alert => <p key={alert.source}>
   664 nm antes ({alert.source === 'original' ? 'original' : 'após diluição'}) · {show(alert.value)}
   {alert.range === 'LOW' ? ' abaixo de ' + show(method.minimumAbsorbance) : ' acima de ' + show(method.maximumAbsorbance)}
  </p>)}
  {calculation.occurrences.map(code => <p key={code}>{occurrences[code]}</p>)}
  <details><summary>Parâmetros e resultados brutos</summary>
   <p>V1 {show(method.extractMl)} mL · C {show(method.pathCm)} cm · V2 {show(calculation.corrected.v2)} L</p>
   <p>K = {show(method.coefficient)} × V1 / (V2 × C) = {show(calculation.corrected.k)}</p>
   <p>Clorofila a · K × (A − D) × DF = {show(calculation.chlorophyll.raw)} µg/L</p>
   <p>Feofitina a · K × ({show(method.quotient)} × D − A) × DF = {show(calculation.pheophytin.raw)} µg/L</p>
  </details>
 </>
}
