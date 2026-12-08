import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Modal } from './common'
import {
 usageLabels, type equipmentService, type EquipmentImportItem, type EquipmentImportResult, type EquipmentReference,
} from '../services/equipment'

const resultLabels: Record<string, string> = {
 CREATED: 'Equipamento cadastrado.',
 CODE_CONFLICT: 'Código já cadastrado neste laboratório.',
 DUPLICATE_CODE: 'Código repetido na seleção.',
 NOT_FOUND: 'Tipo não encontrado no catálogo.',
 INACTIVE: 'Tipo inativo no catálogo.',
 EQUIPMENT_CATEGORY_INVALID: 'Categoria indisponível.',
 EQUIPMENT_PARAMETER_INVALID: 'Revise os parâmetros escolhidos.',
}
type Row = { id: number; entry: EquipmentReference; name: string; code: string; serial: string; parameters: string[]; result?: EquipmentImportResult }
const normalize = (value: string) => value.trim().normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR')
const message = (error: unknown) => error instanceof Error ? error.message : 'Não foi possível acessar o catálogo.'

export function EquipmentCatalog({ api, path, close, reload }: {
 api: ReturnType<typeof equipmentService>; path: string; close: () => void; reload: () => void
}) {
 const [catalog, setCatalog] = useState<EquipmentReference[]>()
 const [search, setSearch] = useState('')
 const [category, setCategory] = useState('')
 const [selected, setSelected] = useState<string[]>([])
 const [rows, setRows] = useState<Row[]>([])
 const [review, setReview] = useState(false)
 const [busy, setBusy] = useState(false)
 const [error, setError] = useState('')
 const nextId = useRef(0)
 const submitting = useRef(false)
 useEffect(() => {
  let active = true
  api.catalog().then(entries => { if (active) setCatalog(entries) })
   .catch(error => { if (active) setError(message(error)) })
  return () => { active = false }
 }, [api])

 function newRow(entry: EquipmentReference): Row {
  return { id: ++nextId.current, entry, name: entry.name, code: '', serial: '', parameters: [] }
 }
 function startReview() {
  const next = rows.filter(row => row.result?.status === 'CREATED' || selected.includes(row.entry.key))
  for (const entry of catalog ?? []) {
   if (selected.includes(entry.key) && !next.some(row => row.entry.key === entry.key && row.result?.status !== 'CREATED'))
    next.push(newRow(entry))
  }
  if (next.filter(row => row.result?.status !== 'CREATED').length > 50) {
   setError('Selecione até 50 unidades por importação.')
   return
  }
  setRows(next)
  setError('')
  setReview(true)
 }
 function update(id: number, changes: Partial<Pick<Row, 'name' | 'code' | 'serial' | 'parameters'>>) {
  setRows(current => current.map(row => row.id === id ? { ...row, ...changes, result: undefined } : row))
 }

 async function submit(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  if (submitting.current) return
  const pending = rows.filter(row => row.result?.status !== 'CREATED')
  const input: EquipmentImportItem[] = pending.map(row => ({
   catalogKey: row.entry.key, name: row.name.trim(), code: row.code.trim(),
   serial: row.serial.trim() || undefined, parameters: row.parameters,
  }))
  if (input.some(row => !row.name || !row.code)) {
   setError('Preencha o nome e o código de cada aparelho.')
   return
  }
  submitting.current = true
  setBusy(true)
  setError('')
  try {
   const { results } = await api.importCatalog(input)
   const byId = new Map(results.map(result => [pending[result.index].id, result]))
   setRows(current => current.map(row => byId.has(row.id) ? { ...row, result: byId.get(row.id) } : row))
   reload()
   setCatalog(await api.catalog())
  } catch (error) { setError(message(error)) }
  finally { setBusy(false); submitting.current = false }
 }

 const entries = catalog ?? []
 const categories = [...new Set(entries.map(entry => entry.category))]
 const visible = entries.filter(entry => (!category || entry.category === category) &&
  [entry.name, entry.type].some(value => normalize(value).includes(normalize(search))))
 const pendingCount = rows.filter(row => row.result?.status !== 'CREATED').length

 return <Modal title="Importar do catálogo" onClose={() => { if (!busy) close() }}>
  {error && <p className="error" role="alert">{error}</p>}
  {review ? <form className="collection-form" onSubmit={submit}>
   <fieldset disabled={busy} className="collection-form">
    {rows.map(row => {
     const created = row.result?.status === 'CREATED'
     return <fieldset className="collection-form" key={row.id}>
      <legend>{row.entry.type} · Unidade {row.id}</legend>
      {created ? <p>{row.name} · {row.code}</p> : <>
       <div className="collection-fields">
        <label className="field">Nome<input required maxLength={500} value={row.name} onChange={event => update(row.id, { name: event.target.value })}/></label>
        <label className="field">Código interno<input required maxLength={500} value={row.code} onChange={event => update(row.id, { code: event.target.value })}/></label>
        <label className="field">Número de série (opcional)<input maxLength={500} value={row.serial} onChange={event => update(row.id, { serial: event.target.value })}/></label>
       </div>
       {row.entry.suggestedParameters.length > 0 && <details>
        <summary>Conferir parâmetros sugeridos</summary>
        <p>Marque apenas os parâmetros que este aparelho mede.</p>
        <div className="stock-actions">{row.entry.suggestedParameters.map(parameter => <label key={parameter}>
         <input type="checkbox" checked={row.parameters.includes(parameter)} onChange={event => update(row.id, {
          parameters: event.target.checked ? [...row.parameters, parameter] : row.parameters.filter(value => value !== parameter),
         })}/> {parameter}
        </label>)}</div>
       </details>}
      </>}
      {row.result && <p role="status">{resultLabels[row.result.status] ?? 'Não foi possível cadastrar este equipamento.'}{' '}
       {row.result.deviceId && <Link to={path + '/' + row.result.deviceId}>{created ? 'Abrir cadastro' : 'Ver cadastro existente'}</Link>}
      </p>}
      <div className="stock-actions">
       <button type="button" className="button small" disabled={pendingCount >= 50} onClick={() => {
        const extra = newRow(row.entry)
        setRows(current => current.flatMap(item => item.id === row.id ? [item, extra] : [item]))
       }}>Adicionar outra unidade</button>
       {!created && <button type="button" className="button small" onClick={() => {
        const remaining = rows.filter(item => item.id !== row.id)
        setRows(remaining)
        if (!remaining.some(item => item.entry.key === row.entry.key))
         setSelected(keys => keys.filter(key => key !== row.entry.key))
       }}>Remover unidade</button>}
      </div>
     </fieldset>
    })}
   </fieldset>
   <div className="stock-actions">
    <button type="button" className="button" disabled={busy} onClick={() => { setReview(false); setError('') }}>Voltar ao catálogo</button>
    {pendingCount > 0 && <button className="button primary" disabled={busy}>{busy ? 'Importando…' : 'Confirmar importação'}</button>}
   </div>
  </form> : <>
   <div className="stock-actions">
    <label className="field">Buscar por nome ou tipo<input type="search" value={search} onChange={event => setSearch(event.target.value)}/></label>
    <label className="field">Categoria<select value={category} onChange={event => setCategory(event.target.value)}>
     <option value="">Todas</option>{categories.map(value => <option key={value}>{value}</option>)}
    </select></label>
   </div>
   {!catalog && !error && <p role="status">Carregando catálogo…</p>}
   {catalog && (visible.length ? <div className="table-wrap stock-catalog-table"><table>
    <thead><tr><th>Selecionar</th><th>Equipamento</th><th>Categoria</th><th>Utilização sugerida</th><th>Cadastros deste tipo</th></tr></thead>
    <tbody>{visible.map(entry => <tr key={entry.key}>
     <td><input type="checkbox" aria-label={entry.name} checked={selected.includes(entry.key)} onChange={event => {
      const checked = event.target.checked
      setSelected(keys => checked ? [...keys, entry.key] : keys.filter(key => key !== entry.key))
     }}/></td>
     <th scope="row">{entry.name}<div>{entry.type}</div></th>
     <td>{entry.category}</td><td>{usageLabels[entry.usage]}</td><td>{entry.registeredCount}</td>
    </tr>)}</tbody>
   </table></div> : <p>Nenhum equipamento para estes filtros.</p>)}
   <div className="stock-actions">
    <p role="status">{selected.length} tipo(s) selecionado(s)</p>
    <button className="button primary" disabled={!selected.some(key => entries.some(entry => entry.key === key))}
     onClick={startReview}>Revisar seleção</button>
   </div>
  </>}
 </Modal>
}
