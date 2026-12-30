import { PlatformSheetCatalog } from '../components/PlatformSheetCatalog'
import { useEffect, useState } from 'react'
import { ArrowUpRight, Building2, CalendarClock, CircleAlert, CreditCard, Layers3, ShieldAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Heading, Panel, Skeleton, usePaths } from '../components/common'
import { date } from '../data/demo'
import { request } from '../services/api'
import type { LaboratoryDTO, PlanDTO, SubscriptionDTO } from '../types/report'
import './platform-dashboard.css'

type DashboardData = {
  laboratories: LaboratoryDTO[]
  plans: PlanDTO[]
  subscriptions: SubscriptionDTO[]
}

const dayMs = 86_400_000
const alertDays = 14

function sampleDashboard(): DashboardData {
  const plans = ['Essencial', 'Profissional', 'Escala'].map((name, index) => ({
    id: String(index), name, price: 149 + index * 150, users: 2 + index * 3,
    reports: 100, storageGB: 5, features: [], active: true,
  }))
  const status = ['ACTIVE', 'ACTIVE', 'EXPIRED', 'UNCONFIGURED', 'LIMIT_EXCEEDED']
  const laboratories = ['LabMoura', 'EcoAnálises', 'Laboratório Cerrado', 'Laboratório Horizonte', 'Laboratório Serra Verde']
    .map((name, index) => ({
      id: 'demo-' + index, name, document: '', responsible: '', planId: index === 3 ? '' : String(index % 3),
      active: true, subscriptionStatus: status[index],
    }))
  const offsets = [4, 19, -2, 0, 25]
  const subscriptions = laboratories.flatMap((laboratory, index) => laboratory.planId ? [{
    id: laboratory.id, laboratoryId: laboratory.id, planId: laboratory.planId,
    startsAt: new Date(Date.now() - 20 * dayMs).toISOString(),
    expiresAt: new Date(Date.now() + offsets[index] * dayMs).toISOString(),
    status: 'ACTIVE', situation: index < 2 ? 'CURRENT' : status[index], autoRenew: false,
  }] : [])
  return { laboratories, plans, subscriptions }
}

type Bar = { id?: string; label: string; count: number; tone?: 'teal' | 'amber' | 'red' | 'gray' }

function BarChart({ bars, unit }: { bars: Bar[]; unit: string }) {
  const max = Math.max(1, ...bars.map(({ count }) => count))
  return <ul className="platform-bars" aria-label={unit}>
    {bars.map(({ id, label, count, tone = 'teal' }) => <li key={id ?? label}>
      <div><span>{label}</span><strong>{count}</strong></div>
      <span className="platform-bar-track" aria-hidden="true">
        <span className={'platform-bar-fill ' + tone} style={{ width: (count / max) * 100 + '%' }}/>
      </span>
    </li>)}
  </ul>
}

export function PlatformDashboard() {
  const { demo, base } = usePaths()
  const [data, setData] = useState<DashboardData>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (demo) return
    const controller = new AbortController()
    const options = { signal: controller.signal }
    Promise.all([
      request<LaboratoryDTO[]>('/laboratories', options),
      request<PlanDTO[]>('/plans', options),
      request<SubscriptionDTO[]>('/subscriptions', options),
    ]).then(([laboratories, plans, subscriptions]) => {
      if (!controller.signal.aborted) setData({ laboratories, plans, subscriptions })
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Falha ao carregar indicadores.')
    })
    return () => controller.abort()
  }, [demo, attempt])

  return <div className="platform-dashboard">
    <Heading title="Dashboard da plataforma" description="Acompanhe laboratórios, planos e vencimentos."
      action={demo && <Badge tone="demo">DEMONSTRAÇÃO</Badge>}/>
    {error && !demo && <div className="error" role="alert">
      {error} <button className="text-button" onClick={() => { setData(undefined); setError(''); setAttempt((value) => value + 1) }}>
        Tentar novamente
      </button>
    </div>}
    {demo ? <DashboardOverview data={sampleDashboard()} base={base} demo/>
      : data ? <DashboardOverview data={data} base={base} demo={false}/>
      : !error && <Skeleton/>}
  </div>
}

function DashboardOverview({ data, base, demo }: { data: DashboardData; base: string; demo: boolean }) {
  const { laboratories, plans, subscriptions } = data
  const now = Date.now()
  const state = (item: SubscriptionDTO) => item.situation ?? item.status
  const active = subscriptions.filter((item) => ['CURRENT', 'ACTIVE'].includes(state(item)) &&
    Date.parse(item.startsAt) <= now && Date.parse(item.expiresAt) > now)
  const attention = subscriptions.filter((item) => state(item) === 'LIMIT_EXCEEDED')
  const scheduled = subscriptions.filter((item) => state(item) === 'SCHEDULED')
  const expired = laboratories.filter((lab) => lab.active !== false && lab.subscriptionStatus === 'EXPIRED')
  const unconfigured = laboratories.filter((lab) => lab.active !== false && lab.subscriptionStatus === 'UNCONFIGURED')
  const upcoming = [...active, ...attention.filter((item) => Date.parse(item.expiresAt) > now)].sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt))
  const endingSoon = upcoming.filter((item) => Date.parse(item.expiresAt) - now <= alertDays * dayMs)
  const labNames = new Map(laboratories.map((lab) => [lab.id, lab.name]))
  const labLink = (id: string, subscription = true) => demo ? base + (subscription ? '/subscriptions' : '/laboratories')
    : base + '/laboratories/' + encodeURIComponent(id) + (subscription ? '?secao=assinatura' : '')
  const metrics = [
    { title: 'Laboratórios', value: laboratories.length, icon: Building2, path: 'laboratories' },
    { title: 'Assinaturas vigentes', value: active.length, icon: CreditCard, path: 'subscriptions' },
    { title: 'Planos disponíveis', value: plans.filter((plan) => plan.active !== false).length, icon: Layers3, path: 'plans' },
    { title: 'Vencem em até 14 dias', value: endingSoon.length, icon: CalendarClock, path: 'subscriptions' },
  ]
  const statuses: Bar[] = [
    { label: 'Vigentes', count: active.length },
    { label: 'Futuras', count: scheduled.length, tone: 'gray' },
    { label: 'Vencidas', count: subscriptions.filter((item) => state(item) === 'EXPIRED').length, tone: 'amber' },
    { label: 'Canceladas', count: subscriptions.filter((item) => ['CANCELED', 'CANCELLED'].includes(state(item))).length, tone: 'red' },
    { label: 'Limite excedido', count: attention.length, tone: 'red' },
  ]
  const otherPeriods = subscriptions.length - statuses.reduce((total, item) => total + item.count, 0)
  if (otherPeriods > 0) statuses.push({ label: 'Outras situações', count: otherPeriods, tone: 'gray' })
  const plansByUsage = plans.map((plan) => ({
    label: plan.name, count: active.filter((item) => item.planId === plan.id).length, id: plan.id,
  })).filter(({ count }) => count > 0).sort((a, b) => b.count - a.count)
  const weekly = ['Até 7 dias', '8 a 14 dias', '15 a 21 dias', '22 a 28 dias'].map((label, index) => ({
    label,
    count: upcoming.filter((item) => {
      const days = Math.ceil((Date.parse(item.expiresAt) - now) / dayMs)
      return days > index * 7 && days <= (index + 1) * 7
    }).length,
  }))
  const alerts = [
    { title: 'Vencimentos próximos', empty: 'Nenhuma assinatura vence nos próximos 14 dias.', icon: CalendarClock, tone: 'amber',
      items: endingSoon.map((item) => ({ id: item.laboratoryId, detail: 'Vence em ' + date(item.expiresAt) })) },
    { title: 'Assinaturas vencidas', empty: 'Nenhum laboratório ativo está com a assinatura vencida.', icon: CircleAlert, tone: 'red',
      items: expired.map((lab) => ({ id: lab.id, detail: 'Renovação pendente' })) },
    { title: 'Limites excedidos', empty: 'Todos os planos vigentes estão dentro do limite de usuários.', icon: ShieldAlert, tone: 'red',
      items: attention.map((item) => ({ id: item.laboratoryId, detail: 'Limite de usuários excedido' })) },
    { title: 'Laboratórios sem assinatura', empty: 'Todos os laboratórios ativos têm assinatura cadastrada.', icon: Building2, tone: 'gray',
      items: unconfigured.map((lab) => ({ id: lab.id, detail: 'Vínculo de plano pendente' })) },
  ]

  return <>
    <div className="platform-metrics">
      {metrics.map(({ title, value, icon: Icon, path }) => <Panel key={title}>
        <span className="metric-icon teal"><Icon size={21} aria-hidden="true"/></span>
        <p><Link to={base + '/' + path}>{title}</Link></p>
        <strong className="big-number">{value.toLocaleString('pt-BR')}</strong>
      </Panel>)}
    </div>
    <div className="platform-dashboard-charts">
      <Panel title="Situação das assinaturas" subtitle="Períodos por situação, incluindo o histórico">
        <BarChart bars={statuses} unit="Quantidade de períodos por situação"/>
      </Panel>
      <Panel title="Assinaturas por plano" subtitle="Distribuição das assinaturas vigentes">
        {plansByUsage.length ? <BarChart bars={plansByUsage} unit="Quantidade de assinaturas por plano"/>
          : <p className="platform-dashboard-empty">Nenhuma assinatura vigente.</p>}
      </Panel>
      <Panel title="Agenda de vencimentos" subtitle="Vigências atuais que terminam nas próximas quatro semanas">
        <BarChart bars={weekly} unit="Quantidade de vencimentos por semana"/>
      </Panel>
    </div>
    {!demo&&<Panel><PlatformSheetCatalog/></Panel>}
    <section aria-labelledby="platform-alerts">
      <h2 id="platform-alerts" className="platform-alerts-heading">Alertas</h2>
      <div className="platform-dashboard-alerts">
        {alerts.map(({ title, empty, icon: Icon, items, tone }) => <Panel key={title} className="platform-alert-card">
          <header>
            <span className={'platform-alert-icon ' + tone}><Icon size={19} aria-hidden="true"/></span>
            <h3>{title}</h3><strong>{items.length}</strong>
          </header>
          {items.length ? <AlertItems items={items} names={labNames}
            link={(id) => labLink(id, title !== 'Laboratórios sem assinatura')}/> : <p>{empty}</p>}
        </Panel>)}
      </div>
    </section>
  </>
}

function AlertItems({ items, names, link }: {
  items: { id: string; detail: string }[]
  names: Map<string, string>
  link: (id: string) => string
}) {
  const renderItem = ({ id, detail }: (typeof items)[number]) => <li key={id + detail}>
    <Link to={link(id)}>
      <span><strong>{names.get(id) ?? 'Laboratório'}</strong><small>{detail}</small></span>
      <ArrowUpRight size={16} aria-hidden="true"/>
    </Link>
  </li>
  return <>
    <ul>{items.slice(0, 3).map(renderItem)}</ul>
    {items.length > 3 && <details>
      <summary className="platform-alert-more">Ver mais {items.length - 3}</summary>
      <ul>{items.slice(3).map(renderItem)}</ul>
    </details>}
  </>
}
