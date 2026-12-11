import { useEffect, useMemo, useState } from 'react'
import { ApiError } from '../services/api'
import {
 chargeUnit, soilAnalysisService, soilFields,
 type SoilCalculation, type SoilEntries, type SoilField, type SoilSheet, type SoilHistory, type SoilMethod,
} from '../services/soil-analysis'
import { Panel } from './common'

type Inputs = Partial<Record<SoilField, { value: string; unit: typeof chargeUnit | 'mg/dm³' }>>
const stages = {
 DRAFT: 'Em preenchimento', IN_REVIEW: 'Aguardando revisão', RETURNED: 'Devolvida', APPROVED: 'Aprovada',
}

function parse(input: Inputs) {
 const entries: SoilEntries = {}
 const invalid: SoilField[] = []
 for (const field of soilFields) {
  const value = input[field]?.value.trim().replace(',', '.')
  if (!value) continue
  const match = value.match(/^([<≤>≥])?\s*(\d{1,12}(?:\.\d{1,12})?)$/)
  if (!match) invalid.push(field)
  else entries[field] = { value: match[2], unit: input[field]?.unit ?? chargeUnit,
   ...(match[1] && { qualifier: match[1] as '<' | '≤' | '>' | '≥' }) }
 }
 return { entries, invalid }
}

function loadInputs(entries: SoilEntries): Inputs {
 return Object.fromEntries(Object.entries(entries).map(([field, entry]) => [
  field, { unit: entry.unit, value: (entry.qualifier ?? '') + entry.value },
 ]))
}

export function SoilAnalysis({ sampleId, laboratoryId, orderId, onChanged, onApproved }: {
 sampleId:string; laboratoryId?:string; orderId?:string; onChanged?:()=>void; onApproved?:()=>void
}) {
 const api = useMemo(() => soilAnalysisService(sampleId, laboratoryId, orderId), [sampleId, laboratoryId, orderId])
 const [enabled, setEnabled] = useState(false)
 const [canReview, setCanReview] = useState(false)
 const [canAnalyze, setCanAnalyze] = useState(false)
 const [method, setMethod] = useState<SoilMethod>()
 const [history, setHistory] = useState<SoilHistory[]>([])
 const [allowMass, setAllowMass] = useState(false)
 const [sheet, setSheet] = useState<SoilSheet | null>(null)
 const [approved, setApproved] = useState<number>()
 const [inputs, setInputs] = useState<Inputs>({})
 const [note, setNote] = useState('')
 const [editing, setEditing] = useState(false)
 const [dirty, setDirty] = useState(false)
 const [busy, setBusy] = useState(false)
 const [message, setMessage] = useState('')
 const [error, setError] = useState('')
 const [previewError, setPreviewError] = useState('')
 const [reload, setReload] = useState(0)
 const [preview, setPreview] = useState<SoilCalculation>()
 const [pdf, setPdf] = useState<Blob>()
 const [url, setUrl] = useState('')
 const parsed = useMemo(() => parse(inputs), [inputs])

 useEffect(() => {
  let active = true
  api.get().then(result => {
   if (!active || !result.enabled) return
   setEnabled(true)
   setCanReview(result.canReview)
   setCanAnalyze(result.canAnalyze)
   setMethod(result.method)
   setHistory(result.history)
   setAllowMass(result.massMethodValidated)
   setSheet(result.current)
   setApproved(result.approvedVersion)
   setInputs(loadInputs(result.current?.calculation.original ?? {}))
   setEditing(false)
   setDirty(false)
  }).catch(error => { if (active) setError(error.message) })
  return () => { active = false }
 }, [api, reload])

 const editable = canAnalyze && sheet?.stage !== 'IN_REVIEW' && (sheet?.stage !== 'APPROVED' || editing)
 useEffect(() => {
  setPreview(undefined)
  setPreviewError('')
  if (!enabled || !editable || !dirty || parsed.invalid.length) return
  const abort = new AbortController()
  const timer = window.setTimeout(() => {
   api.preview(parsed.entries, abort.signal).then(result => {
    if (!abort.signal.aborted) setPreview(result)
   }).catch(error => { if (!abort.signal.aborted) setPreviewError(error.message) })
  }, 250)
  return () => {
   window.clearTimeout(timer)
   abort.abort()
  }
 }, [api, dirty, editable, enabled, parsed])

 useEffect(() => {
  if (!pdf) return
  const objectUrl = URL.createObjectURL(pdf)
  setUrl(objectUrl)
  return () => URL.revokeObjectURL(objectUrl)
 }, [pdf])

 function update(field: SoilField, change: Partial<NonNullable<Inputs[SoilField]>>) {
  setInputs(current => ({
   ...current,
   [field]: { value: '', unit: chargeUnit, ...current[field], ...change },
  }))
  setDirty(true)
  setMessage('')
 }

 async function run(task: () => Promise<void>) {
  setBusy(true)
  setError('')
  setMessage('')
  try { await task() }
  catch (error) {
   setError(error instanceof ApiError && error.status === 409
    ? 'A ficha mudou em outra sessão. Recarregue a versão salva antes de continuar.'
    : error instanceof Error ? error.message : 'Falha ao abrir ou atualizar a ficha.')
  } finally { setBusy(false) }
 }

 function change(action: 'save' | 'submit' | 'approve' | 'return') {
  void run(async () => {
   const result = await api.change(action, sheet,
    action === 'save' ? { entries: parsed.entries } : action === 'return' ? { note } : {})
   setSheet(result)
   setInputs(loadInputs(result.calculation.original))
   setEditing(false)
   setDirty(false)
   setNote('')
   if (result.stage === 'APPROVED') {
    setApproved(result.version)
    onApproved?.()
   }
   onChanged?.()
   void api.get().then(view=>{if(view.enabled)setHistory(view.history)}).catch(()=>setError('Ficha salva. Recarregue para consultar o histórico.'))
   setMessage({ save: 'Rascunho salvo.', submit: 'Ficha encaminhada para revisão.',
    approve: 'Ficha aprovada para homologação.', return: 'Ficha devolvida para ajuste.' }[action])
  })
 }

 if (!enabled) return error ? <p role="alert" className="error">{error}</p> : null
 const calculation = dirty ? preview : sheet?.calculation
 const missing = soilFields.filter(field => (field!=='Na'||method?.includeSodium!==false) && !parsed.entries[field] && !parsed.invalid.includes(field))
 return <Panel title="Análise de solo">
  <p>Homologação · {sheet ? stages[sheet.stage] + ' · versão ' + sheet.version : 'Nova ficha'}</p>
  {method&&<p>Perfil {method.version} · SB {method.includeSodium?'com Na':'sem Na'} · {method.chargeDecimals} casas nos valores de carga.</p>}
  {!canAnalyze&&<p role="status">A análise fica disponível após o aceite na inspeção de recebimento.</p>}
  {sheet?.reviewNote && <p>Motivo da devolução · {sheet.reviewNote}</p>}
  <form onSubmit={event => { event.preventDefault(); if (editable && !busy && !parsed.invalid.length) change('save') }}>
   <fieldset disabled={!editable || busy} className="form-grid">
    <legend>Entradas de bancada</legend>
    {soilFields.map(field => {
     const entry = inputs[field]
     const unit = entry?.unit ?? chargeUnit
     return <div key={field}>
      <label className="field">
       {field} ({unit})
       <input inputMode="decimal" value={entry?.value.replace('.', ',') ?? ''}
        aria-invalid={parsed.invalid.includes(field)} onChange={event => update(field, { value: event.target.value })}/>
      </label>
      {allowMass && (field === 'K' || field === 'Na') && <label className="field">
       Unidade de {field}
       <select value={unit} onChange={event => update(field, { unit: event.target.value as typeof unit })}>
        <option>{chargeUnit}</option><option>mg/dm³</option>
       </select>
      </label>}
     </div>
    })}
   </fieldset>
   {!!missing.length && <p>Entradas pendentes · {missing.join(', ')}</p>}
   {!!parsed.invalid.length && <p role="alert">Confira os valores decimais de {parsed.invalid.join(', ')}.</p>}
   {editable && <button className="button primary" type="submit" disabled={busy || !!parsed.invalid.length}>Salvar rascunho</button>}
  </form>
  {canAnalyze && sheet?.stage === 'APPROVED' && !editing && <button className="button" disabled={busy}
   onClick={() => setEditing(true)}>Iniciar nova revisão</button>}
  {previewError && <p role="alert" className="error">{previewError}</p>}
  {dirty && !calculation && !previewError && !parsed.invalid.length && <p role="status">Calculando prévia…</p>}
  {calculation && <>
   {calculation.conversions.map(conversion => <p key={conversion.field}>
    {conversion.field} convertido de mg/dm³ para {chargeUnit} por divisão por {conversion.divisor}.
   </p>)}
   <details>
    <summary>Valores normalizados em {chargeUnit}</summary>
    <ul>{soilFields.map(field=><li key={field}>{field} · {calculation.normalized?.[field]?.replace('.', ',') ?? '—'}</li>)}</ul>
   </details>
   <table>
    <thead><tr><th>Resultado</th><th>Valor</th><th>Unidade</th></tr></thead>
    <tbody>{calculation.results.map(row => <tr key={row.label}>
     <th scope="row">{row.label}</th>
     <td>{row.display ?? (row.reason === 'ZERO_DENOMINATOR' ? 'Não calculável · denominador zero' : row.reason === 'QUALIFIED_INPUT' ? 'Pendente · valor qualificado exige regra técnica' : 'Pendente · entrada ausente')}</td>
     <td>{row.unit}</td>
    </tr>)}</tbody>
   </table>
   <details>
    <summary>Fórmulas e valores usados</summary>
    <ul>{calculation.results.map(row => <li key={row.label}>
     {row.label} = {row.formula} · {Object.entries(row.operands).map(([name, value]) =>
      name + ' = ' + (value?.replace('.', ',') ?? 'pendente')).join(' · ')}
    </li>)}</ul>
   </details>
  </>}
  {canAnalyze && sheet && (sheet.stage === 'DRAFT' || sheet.stage === 'RETURNED') &&
   <button className="button" disabled={busy || dirty || !!sheet.calculation.missing.length || !!sheet.calculation.qualified?.length}
    onClick={() => change('submit')}>Encaminhar para revisão</button>}
  {canAnalyze && sheet?.stage === 'IN_REVIEW' && canReview && <>
   <button className="button primary" disabled={busy} onClick={() => change('approve')}>Aprovar ficha</button>
   <label className="field">Motivo da devolução<textarea value={note} maxLength={2000}
    disabled={busy} onChange={event => setNote(event.target.value)}/></label>
   <button className="button" disabled={busy || !note.trim()} onClick={() => change('return')}>Devolver ficha</button>
  </>}
  {approved && <button className="button" disabled={busy}
   onClick={() => void run(async () => setPdf(await api.pdf(approved)))}>Conferir prévia do laudo · ficha v{approved}</button>}
  {url && <div className="local-pdf-view">
   <iframe src={url} title="Prévia do laudo de análise de solo"/>
   <a href={url} target="_blank" rel="noreferrer">Abrir prévia em outra aba</a>
  </div>}
  {history.length>0&&<details>
   <summary>Histórico de revisão</summary>
   {history.map(version=><section key={version.version}>
    <h3>Versão {version.version} · {stages[version.stage]}</h3>
    <ul>{version.events.map((event,index)=><li key={event.revision+':'+index}>
     {{save:'Entrada salva',submit:'Enviada para revisão',approve:'Aprovada',return:'Devolvida'}[event.action]}
     {' · '}{event.author||event.actorId}{' · '}{new Date(event.occurredAt).toLocaleString('pt-BR')}
     {event.note&&<p>{event.note}</p>}
    </li>)}</ul>
   </section>)}
  </details>}
  {busy && <p role="status">Processando…</p>}
  {message && <p role="status">{message}</p>}
  {error && <><p role="alert" className="error">{error}</p>
   <button className="button" disabled={busy} onClick={() => { setError(''); setReload(count => count + 1) }}>
    Recarregar versão salva
   </button>
  </>}
 </Panel>
}
