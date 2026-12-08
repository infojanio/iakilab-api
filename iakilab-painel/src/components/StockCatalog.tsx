import { useEffect, useState, type FormEvent } from 'react'
import { Modal } from './common'
import {
 decimalInput, inventoryUnits, stockNumber, type CatalogItem, type CatalogResult, type CatalogSelection,
 type inventoryService,
} from '../services/inventory'

const resultLabels = {
 CREATED: 'Criado',
 ALREADY_IMPORTED: 'Já cadastrado pelo catálogo',
 NOT_FOUND: 'Entrada não encontrada',
 INACTIVE: 'Entrada inativa',
 NAME_CONFLICT: 'Já existe um cadastro com esse nome. Confira o item e escolha outra descrição para criar um cadastro separado.',
 WHOLE_UNITS_REQUIRED: 'Informe um mínimo inteiro para a unidade un.',
}
const normalize = (value: string) => value.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Falha ao acessar o catálogo.'

export function StockCatalog({ api, close, reload, openLocal }: {
 api: ReturnType<typeof inventoryService>; close: () => void; reload: () => Promise<void>
 openLocal: (id: string, action: 'item' | 'entry') => Promise<void>
}) {
 const [catalog, setCatalog] = useState<CatalogItem[]>()
 const [search, setSearch] = useState('')
 const [category, setCategory] = useState('')
 const [selected, setSelected] = useState<string[]>([])
 const [review, setReview] = useState(false)
 const [drafts, setDrafts] = useState<CatalogSelection[]>([])
 const [results, setResults] = useState<CatalogResult[]>()
 const [busy, setBusy] = useState(false)
 const [error, setError] = useState('')
 useEffect(() => {
  let active = true
  api.catalog().then(value => { if (active) setCatalog(value) })
   .catch(error => { if (active) setError(errorMessage(error)) })
  return () => { active = false }
 }, [api])

 const rows = catalog ?? []
 const categories = [...new Set(rows.map(row => row.category))]
 const visible = rows.filter(row => (!category || row.category === category) && normalize(row.name).includes(normalize(search)))
 const chosen = rows.filter(row => selected.includes(row.key))

 async function viewLocal(id: string | null | undefined, action: 'item' | 'entry' = 'item') {
  if (!id) return
  setBusy(true)
  setError('')
  try { await openLocal(id, action) }
  catch (error) { setError(errorMessage(error)) }
  finally { setBusy(false) }
 }

 async function submit(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  const form = new FormData(event.currentTarget)
  const items = chosen.map(({ key }) => ({
   catalogKey: key,
   name: String(form.get(key + '-name') ?? ''),
   unit: form.get(key + '-unit') as CatalogSelection['unit'],
   minimum: decimalInput(form.get(key + '-minimum')),
  }))
  setDrafts(items)
  setBusy(true)
  setError('')
  try {
   const response = await api.importCatalog(items)
   setResults(response.results)
   await Promise.all([reload(), api.catalog().then(setCatalog)])
  } catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
 }

 return <Modal title="Importar do catálogo" onClose={() => { if (!busy) close() }}>
  {error && <p className="error" role="alert">{error}</p>}
  {results ? <>
   <ul aria-label="Resultado da importação">
    {results.map(result => <li key={result.catalogKey}>
     <strong>{drafts.find(item => item.catalogKey === result.catalogKey)?.name}</strong> · {resultLabels[result.status]}
     {result.itemId && <div className="stock-actions">
      <button className="button small" disabled={busy} onClick={() => void viewLocal(result.itemId)}>Ver cadastro</button>
      {['CREATED', 'ALREADY_IMPORTED'].includes(result.status) &&
       <button className="button small" disabled={busy} onClick={() => void viewLocal(result.itemId, 'entry')}>Registrar entrada</button>}
     </div>}
    </li>)}
   </ul>
   <button className="button" disabled={busy} onClick={() => {
    const retryKeys = results.filter(row => ['NAME_CONFLICT', 'WHOLE_UNITS_REQUIRED'].includes(row.status)).map(row => row.catalogKey)
    setSelected(retryKeys)
    setReview(retryKeys.length > 0)
    setResults(undefined)
    setError('')
   }}>Voltar ao catálogo</button>
  </> : review ? <form className="collection-form" onSubmit={submit}>
   <p>Confirme a descrição, a unidade e o estoque mínimo de cada item.</p>
   {chosen.map(row => {
    const draft = drafts.find(item => item.catalogKey === row.key)
    return <fieldset className="collection-form" key={row.key}>
     <legend>{row.name}</legend>
     <label className="field">Descrição<input required maxLength={500} name={row.key + '-name'} defaultValue={draft?.name ?? row.name}/></label>
     <label className="field">Unidade de controle<select name={row.key + '-unit'} defaultValue={draft?.unit ?? row.suggestedUnit}>
      {inventoryUnits.map(unit => <option key={unit}>{unit}</option>)}
     </select></label>
     <label className="field">Estoque mínimo<input required inputMode="decimal" name={row.key + '-minimum'}
      pattern="[0-9]{1,12}([.,][0-9]{1,6})?" defaultValue={draft?.minimum}/></label>
    </fieldset>
   })}
   <div className="stock-actions">
    <button type="button" className="button" disabled={busy} onClick={() => setReview(false)}>Voltar</button>
    <button className="button primary" disabled={busy || !chosen.length}>{busy ? 'Importando…' : 'Confirmar importação'}</button>
   </div>
  </form> : <>
   <div className="stock-actions">
    <label className="field">Buscar por nome<input type="search" value={search} onChange={event => setSearch(event.target.value)}/></label>
    <label className="field">Categoria<select value={category} onChange={event => setCategory(event.target.value)}>
     <option value="">Todas</option>{categories.map(value => <option key={value}>{value}</option>)}
    </select></label>
   </div>
   {!catalog && !error && <p role="status">Carregando catálogo…</p>}
   {catalog && (visible.length ? <div className="table-wrap stock-catalog-table"><table>
    <thead><tr><th>Selecionar</th><th>Nome</th><th>Categoria</th><th>Unidade sugerida</th><th>Situação</th></tr></thead>
    <tbody>{visible.map(row => <tr key={row.key}>
     <td>{row.active && !row.localItemId && <input type="checkbox" aria-label={row.name} checked={selected.includes(row.key)}
      onChange={event => {
       const checked = event.target.checked
       setSelected(keys => checked ? [...keys, row.key] : keys.filter(key => key !== row.key))
      }}/>}</td>
     <th scope="row">{row.name}</th><td>{row.category}</td><td>{row.suggestedUnit}</td>
     <td>{row.localItemId ? <>
      Já importado{!row.active && ' · Inativo no catálogo'}{' '}
      <button className="button small" disabled={busy}
       onClick={() => void viewLocal(row.localItemId)}>Ver cadastro</button>
     </> : 'Disponível para importar'}
      {row.similarItems.length > 0 && <details>
       <summary>Cadastro manual semelhante</summary>
       <ul>{row.similarItems.map(item => <li key={item.id}>
        {item.name} · {item.unit} · Mínimo {stockNumber(item.minimum)}{' '}
        <button className="button small" disabled={busy} onClick={() => void viewLocal(item.id)}>Ver cadastro</button>
       </li>)}</ul>
      </details>}
     </td>
    </tr>)}</tbody>
   </table></div> : <p>Nenhum item para estes filtros.</p>)}
   <div className="stock-actions">
    <p role="status">{selected.length} selecionado(s)</p>
    <button className="button primary" disabled={busy || !selected.length} onClick={() => setReview(true)}>Revisar seleção</button>
   </div>
  </>}
 </Modal>
}
