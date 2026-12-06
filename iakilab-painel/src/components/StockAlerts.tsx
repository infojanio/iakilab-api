import { Link } from 'react-router-dom'
import { Panel, usePaths } from './common'
import type { Inventory } from '../services/inventory'

export function StockAlerts({ stock, compact = false }: { stock: Inventory; compact?: boolean }) {
 const { base } = usePaths()
 const lots = stock.items.flatMap(item => item.lots)
 const alerts = [
  { label: 'Estoque baixo', view: 'items', code: 'LOW', count: stock.items.filter(item => item.status === 'LOW').length },
  { label: 'Sem saldo utilizável', view: 'items', code: 'EMPTY', count: stock.items.filter(item => item.status === 'EMPTY').length },
  { label: 'Validade próxima', view: 'lots', code: 'EXPIRING', count: lots.filter(lot => lot.status === 'EXPIRING').length },
  { label: 'Lote vencido', view: 'lots', code: 'EXPIRED', count: lots.filter(lot => lot.status === 'EXPIRED').length },
 ]
 return <Panel title={compact ? 'Atenção no estoque' : 'Alertas de estoque'}>
  <div className="stock-alerts">{alerts.map(alert => <Link className="stock-alert" key={alert.code}
   to={base + '/inventory?' + new URLSearchParams({ view: alert.view, alert: alert.code })}>
   <strong>{alert.count}</strong> {alert.label}
  </Link>)}</div>
  {!compact && <p>Janela de validade próxima de {stock.warningDays} dias.</p>}
 </Panel>
}
