import { Building2, CheckCircle2, CircleOff, Clock3 } from 'lucide-react'
import { Panel } from './common'

export function SubscriptionIndicators({ laboratories, active, canceled, expired }: {
  laboratories: number
  active: number
  canceled: number
  expired: number
}) {
  const indicators = [
    { label: 'Laboratórios', icon: Building2, value: laboratories },
    { label: 'Ativas', icon: CheckCircle2, value: active },
    { label: 'Canceladas', icon: CircleOff, value: canceled },
    { label: 'Expiradas', icon: Clock3, value: expired },
  ]
  return <div className="platform-metrics">
    {indicators.map(({ label, icon: Icon, value }) => (
      <Panel key={label}>
        <span className="metric-icon teal"><Icon size={21} aria-hidden="true"/></span>
        <p>{label}</p><strong className="big-number">{value}</strong>
      </Panel>
    ))}
  </div>
}
