import { useState } from 'react'
import { inventoryService, type Inventory } from '../services/inventory'
import type { Assay } from '../services/bench'

export function AssayConsumption({ lab, assay, reload }: { lab?: string; assay: Assay; reload: () => void }) {
  const [inventory, show] = useState<Inventory>()
  const [busy, setBusy] = useState(false)
  const [error, notify] = useState('')
  const api = inventoryService(lab)
  return (
    <details
      onToggle={async (e) => {
        if (!e.currentTarget.open) return
        try {
          show(await api.overview())
          notify('')
        } catch {
          notify('Estoque indisponível para este laboratório ou usuário.')
        }
      }}
    >
      <summary>Registrar consumo de reagente ou insumo</summary>
      {inventory && (
        <form
          className="order-row-actions"
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            const data = new FormData(e.currentTarget)
            const lotId = String(data.get('lot'))
            const quantity = String(data.get('quantity')).replace(',', '.')
            const item = inventory.items.find((i) => i.lots.some((l) => l.id === lotId))
            if (
              !item ||
              !window.confirm(
                'Baixar ' +
                  quantity +
                  ' ' +
                  item.unit +
                  ' de ' +
                  item.name +
                  ' do lote ' +
                  item.lots.find((l) => l.id === lotId)?.code +
                  '? Informe o total do ensaio. Só há uma baixa por lote neste ensaio.',
              )
            )
              return
            setBusy(true)
            try {
              await api.consumeAssay({ lotId, quantity, assayId: assay.id, revision: assay.revision })
              reload()
            } catch (e) {
              notify((e as Error).message)
            } finally {
              setBusy(false)
            }
          }}
        >
          <label>
            Lote
            <select required name="lot">
              <option value="">Escolher</option>
              {inventory.items.flatMap((item) =>
                item.lots.map((lot) => (
                  <option key={lot.id} value={lot.id} disabled={['EXPIRED', 'EMPTY'].includes(lot.status)}>
                    {item.name} · {lot.code} · saldo {lot.balance} {item.unit} · validade{' '}
                    {lot.expiresOn || 'não informada'}
                  </option>
                )),
              )}
            </select>
          </label>
          <label>
            Quantidade total
            <input required name="quantity" inputMode="decimal" />
          </label>
          <button disabled={busy} className="button">
            Confirmar baixa
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  )
}
