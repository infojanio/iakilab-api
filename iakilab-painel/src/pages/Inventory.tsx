import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Heading, Modal, Panel, usePaths } from '../components/common'
import { StockCatalog } from '../components/StockCatalog'
import { StockAlerts } from '../components/StockAlerts'
import { useAuth } from '../context/AuthContext'
import { ApiError } from '../services/api'
import {
 decimalInput, inventoryService, inventoryUnits, movementLabels, stockCost, stockDate, stockNumber,
 type Inventory as Stock, type Movement, type StockItem, type StockLot,
} from '../services/inventory'
import './inventory.css'

const views = { items: 'Itens', lots: 'Lotes', movements: 'Movimentações' }
type View = keyof typeof views
type Editor = { action: 'item'; item?: StockItem } | { action: 'entry'; itemId?: string } |
 { action: 'movement'; lot?: StockLot } | { action: 'settings' }
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Falha ao consultar o estoque.'
const lotLabels = { AVAILABLE: 'Disponível', EMPTY: 'Sem saldo', EXPIRED: 'Vencido', EXPIRING: 'Validade próxima' }

export default function Inventory() {
 const { user } = useAuth()
 return <InventoryContent key={user?.laboratoryId} lab={user?.laboratoryId} admin={user?.role === 'ADMIN'}/>
}

function InventoryContent({ lab, admin }: { lab?: string; admin: boolean }) {
 const api = useMemo(() => inventoryService(lab), [lab])
 const [params, setParams] = useSearchParams()
 const rawView = params.get('view')
 const view: View = rawView === 'lots' || rawView === 'movements' ? rawView : 'items'
 const alert = params.get('alert')
 const [stock, setStock] = useState<Stock>()
 const [catalogOpen, setCatalogOpen] = useState(false)
 const [editor, setEditor] = useState<Editor>()
 const [refresh, setRefresh] = useState(0)
 const [error, setError] = useState('')
 const [message, setMessage] = useState('')
 useEffect(() => {
  let active = true
  setError('')
  api.overview().then(value => { if (active) setStock(value) }).catch(error => {
   if (active) setError(error instanceof ApiError && error.status === 404 ? 'Estoque indisponível para este laboratório. A administração da plataforma pode habilitá-lo no cadastro do laboratório.' : errorText(error))
  })
  return () => { active = false }
 }, [api, refresh])
 const open = (editor: Editor) => { setEditor(editor); setMessage('') }
 const saved = () => { setEditor(undefined); setMessage('Registro salvo.'); setRefresh(n => n + 1) }
 const visibleItems = stock?.items.filter(item => !alert || item.status === alert) ?? []
 const visibleLots = stock?.items.flatMap(item => item.lots.filter(lot => !alert || lot.status === alert).map(lot => ({ item, lot }))) ?? []
 return <>
  <Heading title="Estoque de reagentes e insumos"
   action={stock && admin && <button className="button" onClick={() => open({ action: 'settings' })}>Configurar aviso de validade</button>}/>
  {error && <p className="error" role="alert">{error}</p>}
  {!stock && !error && <p role="status">Carregando estoque…</p>}
  {message && <p role="status">{message}</p>}
  {stock && <>
   <StockAlerts stock={stock}/>
   <div className="stock-actions" role="group" aria-label="Áreas do estoque">
    {Object.entries(views).map(([key, label]) => <button type="button" className={view === key ? 'button primary' : 'button'}
     aria-pressed={view === key} key={key} onClick={() => setParams({ view: key })}>{label}</button>)}
    {alert && <button type="button" className="button" onClick={() => setParams({ view })}>Limpar filtro de alerta</button>}
   </div>
   <Panel title={views[view]} action={view === 'items'
    ? <div className="stock-actions">
     <button className="button" onClick={() => setCatalogOpen(true)}>Importar do catálogo</button>
     <button className="button primary" onClick={() => open({ action: 'item' })}>Cadastrar item</button>
    </div>
    : view === 'lots' ? <button className="button primary" disabled={!stock.items.length} onClick={() => open({ action: 'entry' })}>Registrar entrada</button>
    : admin && <button className="button primary" disabled={!stock.items.some(item => item.lots.length)}
      onClick={() => open({ action: 'movement' })}>Registrar perda ou ajuste</button>}>
    {view === 'items' && (visibleItems.length ? <div className="table-wrap"><table>
     <thead><tr><th>Item</th><th>Unidade</th><th>Saldo utilizável</th><th>Mínimo</th><th>Situação</th><th>Ação</th></tr></thead>
     <tbody>{visibleItems.map(item => <tr key={item.id}><th scope="row">{item.name}</th><td>{item.unit}</td>
      <td>{stockNumber(item.usable)}</td><td>{stockNumber(item.minimum)}</td>
      <td>{{ OK: 'Em estoque', LOW: 'Estoque baixo', EMPTY: 'Sem saldo utilizável' }[item.status]}</td>
      <td><button className="button small" onClick={() => open({ action: 'item', item })}>Editar</button></td></tr>)}</tbody>
    </table></div> : <p>Nenhum item para este filtro.</p>)}
    {view === 'lots' && (visibleLots.length ? <div className="table-wrap"><table>
     <thead><tr><th>Lote</th><th>Item</th><th>Fornecedor</th><th>Saldo</th><th>Entrada</th><th>Validade</th><th>Custo unitário</th><th>Situação</th>{admin && <th>Ação</th>}</tr></thead>
     <tbody>{visibleLots.map(({ lot, item }) => <tr key={lot.id}><th scope="row">{lot.code}</th><td>{item.name}</td>
      <td>{lot.supplier ?? '—'}</td><td>{stockNumber(lot.balance)} {item.unit}</td><td>{stockDate(lot.receivedOn)}</td><td>{stockDate(lot.expiresOn)}</td>
      <td>{lot.unitCost === null ? '—' : stockCost(lot.unitCost)}</td><td>{lotLabels[lot.status]}</td>
      {admin && <td><button className="button small" onClick={() => open({ action: 'movement', lot })}>Perda ou ajuste</button></td>}</tr>)}</tbody>
    </table></div> : <p>Nenhum lote para este filtro.</p>)}
    {view === 'movements' && <Movements stock={stock} api={api} refresh={refresh}/>}
   </Panel>
   {catalogOpen && <StockCatalog api={api} close={() => setCatalogOpen(false)}
    reload={async () => { setStock(await api.overview()) }}
    openLocal={async (id, action) => {
     let item = stock.items.find(row => row.id === id)
     if (!item) {
      const latest = await api.overview()
      item = latest.items.find(row => row.id === id)
      if (!item) throw new Error('Cadastro local indisponível.')
      setStock(latest)
     }
     setCatalogOpen(false)
     open(action === 'item' ? { action, item } : { action, itemId: id })
    }}/>}
   {editor && <StockEditor editor={editor} stock={stock} api={api} close={() => setEditor(undefined)} saved={saved}/>}
  </>}
 </>
}

function Movements({ stock, api, refresh }: { stock: Stock; api: ReturnType<typeof inventoryService>; refresh: number }) {
 const { base } = usePaths()
 const [filters, setFilters] = useState({ itemId: '', kind: '', from: '', to: '' })
 const [page, setPage] = useState(1)
 const [result, setResult] = useState<{ rows: Movement[]; hasNext: boolean }>()
 const [error, setError] = useState('')
 useEffect(() => {
  let active = true
  setResult(undefined)
  setError('')
  api.movements({ ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)), page: String(page) })
   .then(value => { if (active) setResult(value) }).catch(error => { if (active) setError(errorText(error)) })
  return () => { active = false }
 }, [api, filters, page, refresh])
 function change(key: keyof typeof filters, value: string) {
  setFilters(current => ({ ...current, [key]: value }))
  setPage(1)
 }
 return <>
  <div className="stock-actions">
   <label className="field">Item<select value={filters.itemId} onChange={event => change('itemId', event.target.value)}>
    <option value="">Todos</option>{stock.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
   </select></label>
   <label className="field">Tipo<select value={filters.kind} onChange={event => change('kind', event.target.value)}>
    <option value="">Todos</option>{Object.entries(movementLabels).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
   </select></label>
   <label className="field">De<input type="date" value={filters.from} onChange={event => change('from', event.target.value)}/></label>
   <label className="field">Até<input type="date" value={filters.to} onChange={event => change('to', event.target.value)}/></label>
  </div>
  {error ? <p className="error" role="alert">{error}</p> : !result ? <p role="status">Carregando movimentações…</p>
   : !result.rows.length ? <p>Nenhuma movimentação para este filtro.</p> : <div className="table-wrap"><table>
    <thead><tr><th>Tipo</th><th>Item / lote</th><th>Quantidade</th><th>Data</th><th>Responsável</th><th>Origem</th><th>Motivo</th></tr></thead>
    <tbody>{result.rows.map(row => <tr key={row.id}><th scope="row">{movementLabels[row.kind]}</th>
     <td>{row.lot.item.name} · {row.lot.code}</td><td>{stockNumber(row.quantity)} {row.lot.item.unit}</td>
     <td>{stockDate(row.occurredOn)}</td><td>{row.actorName}</td>
     <td>{row.preparation ? <Link to={base + '/bottle-preparation?' + new URLSearchParams({ preparo: row.preparation.id })}>
      Preparo {row.preparation.code}</Link> : row.deviceEvent ? <Link to={base+'/equipment/'+row.deviceEvent.device.id+'?tab='+row.deviceEvent.kind}>Equipamento {row.deviceEvent.device.code}</Link> : 'Registro de estoque'}</td><td>{row.reason ?? '—'}</td></tr>)}</tbody>
   </table></div>}
  {(page > 1 || result?.hasNext) && <div className="stock-actions">
   <button className="button" disabled={page < 2} onClick={() => setPage(n => n - 1)}>Anterior</button>
   <span>Página {page}</span>
   <button className="button" disabled={!result?.hasNext} onClick={() => setPage(n => n + 1)}>Próxima</button>
  </div>}
 </>
}

function StockEditor({ editor, stock, api, close, saved }: {
 editor: Editor; stock: Stock; api: ReturnType<typeof inventoryService>; close: () => void; saved: () => void
}) {
 const [busy, setBusy] = useState(false)
 const [error, setError] = useState('')
 const [kind, setKind] = useState<'LOSS' | 'ADJUSTMENT'>('LOSS')
 const item = editor.action === 'item' ? editor.item : undefined
 function chooseItem(): ReactNode {
  return <label className="field">Item<select name="itemId" required defaultValue={editor.action === 'entry' ? editor.itemId ?? '' : ''}>
   <option value="">Selecione</option>{stock.items.map(item => <option key={item.id} value={item.id}>{item.name} ({item.unit})</option>)}
  </select></label>
 }
 async function submit(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  const form = new FormData(event.currentTarget)
  const text = (key: string) => String(form.get(key) ?? '').trim()
  setBusy(true)
  setError('')
  try {
   switch (editor.action) {
    case 'item':
     await api.item({ name: text('name'), unit: item?.unit ?? text('unit'), minimum: decimalInput(form.get('minimum')) }, item?.id)
     break
    case 'entry':
     await api.entry({ itemId: text('itemId'), code: text('code'), quantity: decimalInput(form.get('quantity')),
      receivedOn: text('receivedOn'), supplier: text('supplier') || undefined, expiresOn: text('expiresOn') || undefined, unitCost: decimalInput(form.get('unitCost')) || undefined })
     break
    case 'movement': {
     const entered = decimalInput(form.get('quantity'))
     const quantity = kind === 'LOSS' && entered ? '-' + entered.replace(/^-/, '') : entered
     await api.movement({ lotId: text('lotId'), kind, quantity, reason: text('reason') })
     break
    }
    case 'settings':
     await api.settings(Number(text('warningDays')))
     break
   }
   saved()
  } catch (error) { setError(errorText(error)) } finally { setBusy(false) }
 }
 return <Modal title={{ item: item ? 'Editar item' : 'Cadastrar item', entry: 'Registrar entrada',
  movement: 'Registrar perda ou ajuste', settings: 'Aviso de validade' }[editor.action]} onClose={() => { if (!busy) close() }}>
  <form onSubmit={submit} className="collection-form">
   {editor.action === 'item' && <>
    <label className="field">Nome<input name="name" required defaultValue={item?.name} maxLength={500}/></label>
    <label className="field">Unidade de controle<select name="unit" disabled={!!item} defaultValue={item?.unit ?? 'un'}>
     {inventoryUnits.map(unit => <option key={unit}>{unit}</option>)}
    </select></label>
    <label className="field">Estoque mínimo<input name="minimum" inputMode="decimal" required defaultValue={stockNumber(item?.minimum ?? '0')}/></label>
   </>}
   {editor.action === 'entry' && <>
    {chooseItem()}
    <label className="field">Código do lote<input name="code" required maxLength={500}/></label>
    <label className="field">Quantidade na unidade de controle<input name="quantity" inputMode="decimal" required/></label>
    <label className="field">Data de entrada<input name="receivedOn" type="date" required defaultValue={stock.today} max={stock.today}/></label>
    <label className="field">Fornecedor<input name="supplier" maxLength={500}/></label>
    <label className="field">Validade<input name="expiresOn" type="date"/></label>
    <label className="field">Custo unitário em R$<input name="unitCost" inputMode="decimal"/></label>
   </>}
   {editor.action === 'movement' && <>
    <label className="field">Lote<select name="lotId" required defaultValue={editor.lot?.id ?? ''}>
     <option value="">Selecione</option>{stock.items.flatMap(item => item.lots.map(lot =>
      <option key={lot.id} value={lot.id}>{item.name} · {lot.code} · {stockNumber(lot.balance)} {item.unit}</option>))}
    </select></label>
    <label className="field">Tipo<select value={kind} onChange={event => setKind(event.target.value as typeof kind)}>
     <option value="LOSS">Perda</option><option value="ADJUSTMENT">Ajuste</option>
    </select></label>
    <label className="field">{kind === 'LOSS' ? 'Quantidade da perda' : 'Variação de saldo (positiva ou negativa)'}
     <input name="quantity" inputMode="decimal" required/></label>
    <label className="field">Motivo<textarea name="reason" required maxLength={500}/></label>
   </>}
   {editor.action === 'settings' && <label className="field">Antecedência em dias<input name="warningDays" type="number"
    min={1} max={365} required defaultValue={stock.warningDays}/></label>}
   {error && <p role="alert" className="error">{error}</p>}
   <button className="button primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
  </form>
 </Modal>
}
