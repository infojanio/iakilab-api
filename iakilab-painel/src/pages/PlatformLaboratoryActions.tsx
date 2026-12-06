import { useEffect, useState, type FormEvent } from 'react'
import { request } from '../services/api'
import type { PlanDTO } from '../types/report'
import { periodEnd } from './platform-catalog'
import { date } from '../data/demo'

export type PlatformPeriod = {
  id: string
  planId: string
  startsAt: string
  expiresAt: string
  situation: string
  cancelAtPeriodEnd: boolean
  plan: { name: string; maxUsers: number | null; durationDays?: number }
}

export type PlatformMember = {
  role: 'ADMIN' | 'ANALISTA'
  active: boolean
  user: { id: string; name: string; email: string; active: boolean; firstAccess: string | null }
}

type ActionProps = { laboratoryId: string; onSaved: () => void }
type Change = 'create' | 'renew' | 'switch' | 'cancel' | 'reactivate' | 'cancelFuture' | 'adjustExpiry'

export function SubscriptionActions({ laboratoryId, periods, activeUsers, onSaved }: ActionProps & {
  periods: PlatformPeriod[]
  activeUsers: number
}) {
  const [plans, setPlans] = useState<PlanDTO[]>([])
  const [action, setAction] = useState<Change>('create')
  const [planId, setPlanId] = useState('')
  const [futureId, setFutureId] = useState('')
  const [startsAt, setStartsAt] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const current = periods.find(({ situation }) => situation === 'CURRENT' || situation === 'LIMIT_EXCEEDED')
  const previous = current ?? periods.find(({ situation }) => ['EXPIRED', 'CANCELED', 'CANCELLED'].includes(situation))
  const needsPlan = action === 'create' || action === 'switch'
  const needsStart = action === 'create' || (action === 'renew' && !current)
  const needsEnd = action === 'create' || action === 'switch' || action === 'renew' || action === 'adjustExpiry'
  const future = periods.filter(({ situation }) => situation === 'SCHEDULED')
  const target = action === 'cancelFuture' || (action === 'adjustExpiry' && !current)
    ? future.find(({ id }) => id === futureId) : previous
  const effectiveDate = action === 'switch' ? new Date().toISOString().slice(0, 10) : action === 'cancelFuture' ? target?.startsAt : needsStart ? startsAt : current?.expiresAt
  const duration = (needsPlan ? plans.find(({ id }) => id === planId)?.durationDays : previous?.plan.durationDays) ?? 30
  const suggestedExpiry = action === 'adjustExpiry' ? target?.expiresAt.slice(0, 10) ?? ''
    : effectiveDate ? periodEnd(effectiveDate, duration) : ''
  const limit = needsPlan ? plans.find(({ id }) => id === planId)?.users : previous?.plan.maxUsers
  const excess = needsEnd && action !== 'adjustExpiry' && limit != null ? Math.max(0, activeUsers - limit) : 0

  useEffect(() => {
    const controller = new AbortController()
    request<PlanDTO[]>('/plans', { signal: controller.signal })
      .then((items) => setPlans(items.filter(({ active }) => active !== false)))
      .catch((reason: Error) => { if (!controller.signal.aborted) setError(reason.message) })
    return () => controller.abort()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || excess > 0 || (action !== 'create' && !target)) return
    setSaving(true)
    setError('')
    try {
      const payload = action === 'create'
        ? { laboratoryId, planId, startsAt, expiresAt: expiresAt || suggestedExpiry }
        : { action: action === 'cancelFuture' ? 'cancel' : action, ...(needsPlan && { planId }), ...(needsStart && { startsAt }), ...(needsEnd && { expiresAt: expiresAt || suggestedExpiry }) }
      const path = action === 'create' ? '/subscriptions'
        : '/laboratories/' + laboratoryId + '/subscriptions/' + target?.id + '/actions'
      await request(path, { method: 'POST', body: JSON.stringify(payload) })
      setAction('create')
      setStartsAt('')
      setExpiresAt('')
      onSaved()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Falha ao salvar a assinatura.')
    } finally {
      setSaving(false)
    }
  }

  return <form onSubmit={submit}>
    <fieldset disabled={saving}>
      <label className="field">Operação<select value={action} onChange={(event) => { setAction(event.target.value as Change); setExpiresAt('') }}>
        <option value="create">Vincular plano</option>
        {previous && <option value="renew">{current ? 'Renovar' : 'Reabrir vigência'}</option>}
        {current && !current.cancelAtPeriodEnd && <>
          <option value="cancel">Programar cancelamento</option>
        </>}
        {current && <option value="switch">Trocar plano imediatamente</option>}
        {(current || future.length > 0) && <option value="adjustExpiry">Alterar vencimento</option>}
        {future.length > 0 && <option value="cancelFuture">Cancelar período futuro</option>}
        {current?.cancelAtPeriodEnd && <option value="reactivate">Desfazer cancelamento</option>}
      </select></label>
      {needsPlan && <label className="field">Plano<select value={planId} required onChange={(event) => setPlanId(event.target.value)}>
        <option value="">Selecione</option>
        {plans.filter(({ id }) => action !== 'switch' || id !== current?.planId).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>}
      {(action === 'cancelFuture' || (action === 'adjustExpiry' && !current)) && <label className="field">Período futuro<select required value={futureId}
        onChange={(event) => setFutureId(event.target.value)}>
        <option value="">Selecione</option>
        {future.map((period) => <option key={period.id} value={period.id}>{period.plan.name} · {date(period.startsAt)}</option>)}
      </select></label>}
      {needsStart && <label className="field">Início<input required type="date" value={startsAt}
        onChange={(event) => setStartsAt(event.target.value)}/></label>}
      {needsEnd && <label className="field">Vencimento<input required type="date" value={expiresAt || suggestedExpiry}
        onChange={(event) => setExpiresAt(event.target.value)}/></label>}
      {action === 'switch' && <p>Ao confirmar, a vigência atual termina e o novo plano começa imediatamente. Vigências futuras que coincidirem com o novo período serão canceladas.</p>}
      {effectiveDate && action !== 'adjustExpiry' && <p>{action === 'cancelFuture' ? 'Cancelar agora o período que começaria em ' : action === 'reactivate' ? 'Cancelamento a desfazer em ' : 'Data efetiva da operação: '}{date(effectiveDate)}</p>}
      {needsEnd && action !== 'adjustExpiry' && limit != null && <p>Vínculos ativos: {activeUsers}. Limite do plano: {limit}.{excess > 0 && ' Excedente: ' + excess + '.'}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary" disabled={excess > 0}>Confirmar operação</button>
    </fieldset>
  </form>
}

export function MembershipActions({ laboratoryId, members, onSaved }: ActionProps & { members: PlatformMember[] }) {
  const [mode, setMode] = useState<'existing' | 'new'>('existing')
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [role, setRole] = useState<PlatformMember['role']>('ANALISTA')
  const [active, setActive] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  function selectMember(member: PlatformMember) {
    setMode('existing')
    setEmail(member.user.email)
    setRole(member.role)
    setActive(member.active)
  }

  async function resend(userId: string) {
    if (saving) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await request<{ firstAccess: string }>(
        '/laboratories/' + laboratoryId + '/memberships/' + userId + '/first-access',
        { method: 'POST' },
      )
      setNotice(result.firstAccess === 'SENT' ? 'Link enviado.' : 'Falha no envio. Você pode reenviar o link.')
      onSaved()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Falha ao reenviar o link.')
    } finally {
      setSaving(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await request<{ firstAccess?: string }>(mode === 'new' ? '/users' : '/laboratories/' + laboratoryId + '/memberships', {
        method: mode === 'new' ? 'POST' : 'PUT',
        body: JSON.stringify(mode === 'new' ? { laboratoryId, name, email, role } : { email, role, active }),
      })
      if (mode === 'new') setNotice(result.firstAccess === 'SENT' ? 'Conta criada e link enviado.' : 'Conta criada. Use Reenviar link para tentar o envio novamente.')
      setEmail('')
      setName('')
      setActive(true)
      onSaved()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Falha ao salvar o vínculo.')
    } finally {
      setSaving(false)
    }
  }

  return <>
    {members.length === 0 ? <p>Nenhum vínculo cadastrado.</p> :
      <div className="table-wrap"><table>
        <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Vínculo</th><th>Primeiro acesso</th><th>Ação</th></tr></thead>
        <tbody>{members.map((member) => <tr key={member.user.id}>
          <td>{member.user.name}</td><td>{member.user.email}</td><td>{member.role}</td>
          <td>{member.active ? 'Ativo' : 'Inativo'}{!member.user.active && ' · Conta desativada'}</td>
          <td>{member.user.firstAccess === 'FAILED' ? 'Falha no envio' :
            member.user.firstAccess === 'SENT' ? 'Link enviado' :
            member.user.firstAccess === 'PENDING' ? 'Envio pendente' : '—'}</td>
          <td>
            <button type="button" className="button small" onClick={() => selectMember(member)}>Editar vínculo</button>
            {member.active && member.user.active && member.user.firstAccess && <button type="button" className="button small"
              disabled={saving} onClick={() => void resend(member.user.id)}>Reenviar link</button>}
          </td>
        </tr>)}</tbody>
      </table></div>}
    {notice && <p role="status">{notice}</p>}
    <form onSubmit={submit}>
      <fieldset disabled={saving}>
        <label className="field">Operação<select value={mode} onChange={(event) => setMode(event.target.value as typeof mode)}>
          <option value="existing">Vincular ou editar conta existente</option>
          <option value="new">Criar conta</option>
        </select></label>
        {mode === 'new' && <label className="field">Nome<input required value={name} onChange={(event) => setName(event.target.value)}/></label>}
        <label className="field">E-mail<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)}/></label>
        <label className="field">Perfil<select value={role} onChange={(event) => setRole(event.target.value as typeof role)}>
          <option value="ANALISTA">ANALISTA</option><option value="ADMIN">ADMIN</option>
        </select></label>
        {mode === 'new' ? <p>A conta será criada com um link para definir a senha.</p>
          : <label><input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)}/> Vínculo ativo</label>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button primary">Salvar vínculo</button>
      </fieldset>
    </form>
  </>
}
