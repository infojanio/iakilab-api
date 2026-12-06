import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { PrepLot } from '../services/collection-preparation'
import {
 decimalInput, inventoryService, stockCost, stockDate, stockNumber, type Inventory,
} from '../services/inventory'

const errorText = (error: unknown) => error instanceof Error ? error.message : 'Não foi possível concluir a operação.'
const localInput = (value = new Date().toISOString()) => {
 const date = new Date(value)
 return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const amount = (value: string) => {
 if (!/^\d{1,18}(\.\d{1,6})?$/.test(value)) return 0n
 const [whole, fraction = ''] = value.split('.')
 return BigInt(whole + fraction.padEnd(6, '0'))
}
function quantity(value: bigint): string {
 if (value < 0n) return '−' + quantity(-value)
 const text = value.toString().padStart(7, '0')
 const fraction = text.slice(-6).replace(/0+$/, '')
 return text.slice(0, -6) + (fraction ? ',' + fraction : '')
}

export function StockPreparationForm({ lot, lab, saved }: { lot?: PrepLot; lab?: string; saved: () => Promise<void> }) {
 const api = useMemo(() => inventoryService(lab), [lab])
 const [id] = useState(() => lot?.id ?? crypto.randomUUID())
 const [stock, setStock] = useState<Inventory>()
 const [lines, setLines] = useState(() => (lot?.record.inputs ?? []).map((line, index) => ({
  key: index, lotId: line.lotId ?? '', quantity: line.quantity ?? '',
 })))
 const [next, setNext] = useState(lines.length)
 const [lineItems, setLineItems] = useState<Record<number, string>>({})
 const [dirty, setDirty] = useState(false)
 const [confirming, setConfirming] = useState(false)
 const [busy, setBusy] = useState(false)
 const [error, setError] = useState('')
 useEffect(() => {
  let active = true
  api.overview().then(stock => { if (active) setStock(stock) })
   .catch(error => { if (active) setError(errorText(error)) })
  return () => { active = false }
 }, [api])

 const byLot = new Map(stock?.items.flatMap(item => item.lots.map(lot => [lot.id, { lot, item }] as const)))
 const lotTotals = new Map<string, bigint>()
 const itemTotals = new Map<string, bigint>()
 for (const line of lines) {
  const found = byLot.get(line.lotId)
  if (!found) continue
  const consumed = amount(line.quantity)
  lotTotals.set(line.lotId, (lotTotals.get(line.lotId) ?? 0n) + consumed)
  itemTotals.set(found.item.id, (itemTotals.get(found.item.id) ?? 0n) + consumed)
 }
 function change(key: number, value: { lotId?: string; quantity?: string }) {
  setDirty(true)
  setLines(current => current.map(line => line.key === key ? { ...line, ...value } : line))
 }
 async function run(action: () => Promise<unknown>) {
  if (busy) return
  setBusy(true)
  setError('')
  try { await action(); await saved() }
  catch (error) { setError(errorText(error)) }
  finally { setBusy(false) }
 }
 function save(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  const data = new FormData(event.currentTarget)
  const text = (name: string) => String(data.get(name) ?? '').trim()
  const timestamp = (name: string) => text(name) ? new Date(text(name)).toISOString() : undefined
  void run(() => api.draft(id, {
   expected: lot?.revision ?? null, code: text('code'), bottleType: text('bottleType'), quantity: Number(text('quantity')),
   preparedAt: timestamp('preparedAt'), expiresAt: timestamp('expiresAt'), responsible: text('responsible'),
   condition: text('condition') || undefined, inputs: lines.map(({ lotId, quantity }) => ({ lotId, quantity })),
  }))
 }
 return <form className="collection-form" onSubmit={save} onChange={() => { setDirty(true); setConfirming(false) }}>
  {!stock && !error && <p role="status">Carregando lotes de estoque…</p>}
  <fieldset disabled={busy || !stock}>
   <div className="collection-fields">
    <label className="field">Código do lote preparado<input name="code" defaultValue={lot?.code} required maxLength={500}/></label>
    <label className="field">Tipo de frasco<input name="bottleType" defaultValue={lot?.bottleType} required maxLength={500}/></label>
    <label className="field">Frascos aptos produzidos<input name="quantity" type="number" min={0} max={100000} defaultValue={lot?.quantity} required/></label>
    <label className="field">Data e hora do preparo<input name="preparedAt" type="datetime-local" defaultValue={localInput(lot?.preparedAt)} required/></label>
    <label className="field">Validade do preparo<input name="expiresAt" type="datetime-local" defaultValue={lot?.expiresAt ? localInput(lot.expiresAt) : ''}/></label>
    <label className="field">Responsável<input name="responsible" defaultValue={lot?.record.responsible} required maxLength={500}/></label>
    <label className="field">Condição de uso<input name="condition" defaultValue={lot?.record.condition} maxLength={500}/></label>
   </div>
   <fieldset>
    <legend>Insumos consumidos no preparo</legend>
    {lines.map(line => {
     const selected = byLot.get(line.lotId)
     return <div key={line.key} className="stock-preparation-line">
      <label className="field">Item
       <select value={selected?.item.id ?? lineItems[line.key] ?? ''} required onChange={event => {
        const itemId = event.target.value
        setLineItems(current => ({ ...current, [line.key]: itemId }))
        change(line.key, { lotId: '' })
       }}>
        <option value="">Selecione</option>{stock?.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
       </select>
      </label>
      <label className="field">Lote de origem
       <select value={line.lotId} required onChange={event => change(line.key, { lotId: event.target.value })}>
        <option value="">Selecione</option>
        {stock?.items.find(item => item.id === (selected?.item.id ?? lineItems[line.key]))?.lots
         .filter(lot => lot.id === line.lotId || lot.status === 'AVAILABLE' || lot.status === 'EXPIRING')
         .map(lot => <option key={lot.id} value={lot.id}>
          {lot.code} · {stockNumber(lot.balance)} {stock?.items.find(item => item.id === lot.itemId)?.unit} · validade {stockDate(lot.expiresOn)}
         </option>)}
       </select>
      </label>
      <label className="field">Consumo real{selected && ' (' + selected.item.unit + ')'}
       <input inputMode="decimal" value={stockNumber(line.quantity)} required onChange={event =>
        change(line.key, { quantity: decimalInput(event.target.value) })}/>
      </label>
      <button type="button" className="button small" onClick={() => { setDirty(true); setLines(current => current.filter(row => row.key !== line.key)) }}>Remover</button>
      {selected && <p>{selected.lot.unitCost === null ? 'Custo pendente'
       : 'Custo da linha ' + stockCost(String(Number(amount(line.quantity) * amount(selected.lot.unitCost)) / 1e12))}</p>}
      {selected?.lot.status === 'EXPIRED' && <p className="error">Lote vencido.</p>}
      {selected && (lotTotals.get(selected.lot.id) ?? 0n) > amount(selected.lot.balance) && <p className="error">Saldo insuficiente neste lote.</p>}
     </div>
    })}
    <button type="button" className="button" disabled={!stock?.items.length || lines.length >= 100} onClick={() => {
     setLines(current => [...current, { key: next, lotId: '', quantity: '' }]); setNext(n => n + 1); setDirty(true)
    }}>Adicionar insumo</button>
    {!stock?.items.length && <p>Cadastre os itens e registre os lotes na página de estoque.</p>}
   </fieldset>
   {stock?.items.filter(item => itemTotals.has(item.id)).map(item => {
    const projected = amount(item.usable) - (itemTotals.get(item.id) ?? 0n)
    return <p key={item.id}>{item.name} · saldo projetado {quantity(projected)} {item.unit}
     {projected <= amount(item.minimum) && ' · No mínimo ou abaixo do mínimo'}</p>
   })}
   <div className="stock-actions">
    <button type="submit" className="button" disabled={busy}>Salvar rascunho</button>
    {lot?.stage === 'DRAFT' && !confirming && <button type="button" className="button primary"
     disabled={busy || dirty} onClick={() => setConfirming(true)}>Finalizar preparo</button>}
    {lot?.stage === 'DRAFT' && confirming && <>
     <span>A finalização registra a baixa dos insumos no estoque.</span>
     <button type="button" className="button primary" disabled={busy || dirty}
      onClick={() => void run(() => api.finalize(id, lot.revision ?? 1))}>Confirmar finalização</button>
     <button type="button" className="button" onClick={() => setConfirming(false)}>Cancelar</button>
    </>}
   </div>
   {lot?.stage === 'DRAFT' && dirty && <p>Salve as alterações no rascunho antes de finalizar.</p>}
  </fieldset>
  {busy && <p role="status">Processando…</p>}
  {error && <p role="alert" className="error">{error}</p>}
 </form>
}

export function ReversePreparation({ lot, lab, saved }: { lot: PrepLot; lab?: string; saved: () => Promise<void> }) {
 const [open, setOpen] = useState(false)
 const [pending, setPending] = useState(false)
 const [error, setError] = useState('')
 if (lot.stage !== 'FINALIZED') return null
 if (!open) return <button type="button" className="button small" onClick={() => setOpen(true)}>Estornar preparo</button>
 return <form className="collection-form" onSubmit={async event => {
  event.preventDefault()
  if (pending) return
  const reason = String(new FormData(event.currentTarget).get('reason') ?? '').trim()
  setPending(true)
  setError('')
  try { await inventoryService(lab).reverse(lot.id, reason); await saved(); setOpen(false) }
  catch (error) { setError(errorText(error)) }
  finally { setPending(false) }
 }}>
  <label className="field">Motivo do estorno<textarea name="reason" required maxLength={500}/></label>
  <button className="button" disabled={pending}>Confirmar estorno</button>
  {error && <p role="alert" className="error">{error}</p>}
 </form>
}
