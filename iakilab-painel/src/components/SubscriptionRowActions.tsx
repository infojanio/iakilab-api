import { useEffect, useState, type FormEvent } from 'react'
import { date } from '../data/demo'
import { periodEnd } from '../pages/platform-catalog'
import { request } from '../services/api'
import type { PlanDTO, SubscriptionDTO } from '../types/report'
import { Modal } from './common'

type Action = 'renew' | 'switch' | 'adjustExpiry' | 'reactivate' | 'reopen' | 'cancel'

const labels: Record<Action, string> = {
  renew: 'Renovar assinatura',
  switch: 'Trocar assinatura',
  adjustExpiry: 'Alterar vencimento',
  reactivate: 'Desfazer cancelamento',
  reopen: 'Reativar assinatura',
  cancel: 'Cancelar assinatura',
}

type Props = {
  subscription: SubscriptionDTO
  laboratory: string
  plans: PlanDTO[]
  onSaved: (message: string) => void
}

export function SubscriptionRowActions(props: Props) {
  const [action, setAction] = useState<Action>()
  const { subscription, plans, onSaved } = props
  const status = subscription.situation ?? subscription.status
  const current = ['ACTIVE', 'CURRENT', 'LIMIT_EXCEEDED'].includes(status)
  const scheduled = status === 'SCHEDULED'
  const ended = ['EXPIRED', 'CANCELED', 'CANCELLED'].includes(status)
  const pendingCancellation = subscription.cancelAtPeriodEnd === true
  const duration = plans.find(({ id }) => id === subscription.planId)?.durationDays ?? 30

  return <>
    <div className="subscription-row-actions">
      {current && !pendingCancellation && <>
        <button type="button" className="text-button" onClick={() => setAction('renew')}>Renovar +{duration} dias</button>
      </>}
      {current && <button type="button" className="text-button" onClick={() => setAction('switch')}>{labels.switch}</button>}
      {(current || scheduled) &&
        <button type="button" className="text-button" onClick={() => setAction('adjustExpiry')}>{labels.adjustExpiry}</button>}
      {current && pendingCancellation &&
        <button type="button" className="text-button" onClick={() => setAction('reactivate')}>{labels.reactivate}</button>}
      {ended &&
        <button type="button" className="text-button" onClick={() => setAction('reopen')}>{labels.reopen}</button>}
      {(scheduled || (current && !pendingCancellation)) &&
        <button type="button" className="text-button" onClick={() => setAction('cancel')}>{labels.cancel}</button>}
    </div>
    {action && <ActionDialog {...props} action={action} scheduled={scheduled} duration={duration}
      onClose={() => setAction(undefined)} onSaved={(message) => { setAction(undefined); onSaved(message) }}/>}
  </>
}

function ActionDialog({ subscription, laboratory, plans, action, scheduled, duration, onClose, onSaved }:
  Props & { action: Action; scheduled: boolean; duration: number; onClose: () => void }) {
  const [planId, setPlanId] = useState('')
  const [startsAt, setStartsAt] = useState(() => new Date().toISOString().slice(0, 10))
  const [manualExpiry, setManualExpiry] = useState<string>()
  const [activeUsers, setActiveUsers] = useState<number>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const previousExpiry = subscription.expiresAt.slice(0, 10)
  const effectiveStart = action === 'switch' ? new Date().toISOString().slice(0, 10) : action === 'reopen' ? startsAt : previousExpiry
  const selectedPlan = plans.find(({ id }) => id === planId)
  const suggestedExpiry = action === 'adjustExpiry' ? previousExpiry
    : periodEnd(effectiveStart, action === 'switch' ? selectedPlan?.durationDays ?? 30 : duration)
  const expiresAt = manualExpiry ?? suggestedExpiry
  const showExpiry = ['switch', 'adjustExpiry', 'reopen'].includes(action)
  const needsDates = showExpiry || action === 'renew'
  const limit = selectedPlan?.users
  const excess = activeUsers != null && limit != null ? Math.max(0, activeUsers - limit) : 0

  useEffect(() => {
    if (action !== 'switch') return
    const controller = new AbortController()
    request<{ usage: { activeUsers: number } }>('/laboratories/' + subscription.laboratoryId, { signal: controller.signal })
      .then(({ usage }) => setActiveUsers(usage.activeUsers))
      .catch((reason: Error) => { if (!controller.signal.aborted) setError(reason.message) })
    return () => controller.abort()
  }, [action, subscription.laboratoryId])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || excess > 0 || (action === 'switch' && activeUsers == null)) return
    setError('')
    setBusy(true)
    try {
      const payload = {
        action: action === 'reopen' ? 'renew' : action,
        ...(action === 'switch' && { planId }),
        ...(action === 'reopen' && { startsAt }),
        ...(needsDates && { expiresAt }),
      }
      await request('/laboratories/' + subscription.laboratoryId + '/subscriptions/' + subscription.id + '/actions', {
        method: 'POST', body: JSON.stringify(payload),
      })
      const messages: Record<Action, string> = {
        renew: 'Assinatura renovada.', switch: 'Novo plano ativo. Vigência anterior encerrada.',
        adjustExpiry: 'Vencimento atualizado.', reactivate: 'Cancelamento desfeito.',
        reopen: 'Nova vigência cadastrada.', cancel: scheduled ? 'Período futuro cancelado.' : 'Cancelamento programado.',
      }
      onSaved(messages[action])
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível atualizar a assinatura.')
    } finally {
      setBusy(false)
    }
  }

  return <Modal title={labels[action]} onClose={() => { if (!busy) onClose() }}>
    <p><strong>{laboratory}</strong></p>
    <form onSubmit={submit} aria-busy={busy}>
      <fieldset disabled={busy}>
        {action === 'renew' && <p>Renovar por mais {duration} dias, de {date(effectiveStart)} até {date(expiresAt)}?</p>}
        {action === 'cancel' && <p>{scheduled
          ? 'Cancelar agora o período que começaria em ' + date(subscription.startsAt) + '?'
          : 'Programar o cancelamento para ' + date(previousExpiry) + '?'}</p>}
        {action === 'reactivate' && <p>Desfazer o cancelamento programado para {date(previousExpiry)}?</p>}
        {action === 'switch' && <>
          <p>O plano atual termina e o novo começa imediatamente ao confirmar, em {date(effectiveStart)}.</p>
          <p>Vigências futuras que coincidirem com o novo período serão canceladas.</p>
          <label className="field">Novo plano<select required value={planId}
            onChange={(event) => { setPlanId(event.target.value); setManualExpiry(undefined) }}>
            <option value="">Selecione o plano</option>
            {plans.filter((plan) => plan.active !== false && plan.id !== subscription.planId)
              .map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
          </select></label>
          {selectedPlan && activeUsers != null && <p>Vínculos ativos: {activeUsers}. Novo limite: {limit ?? 'ilimitado'}.
            {excess > 0 && ' Excedente: ' + excess + '.'}
          </p>}
        </>}
        {action === 'reopen' && <label className="field">Início da nova vigência
          <input type="date" required value={startsAt} onChange={(event) => {
            setStartsAt(event.target.value); setManualExpiry(undefined)
          }}/>
        </label>}
        {showExpiry && <label className="field">Novo vencimento
          <input type="date" required value={expiresAt} onChange={(event) => setManualExpiry(event.target.value)}/>
        </label>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-footer">
          <button type="button" className="button" onClick={onClose}>Voltar</button>
          <button type="submit" className="button primary" disabled={excess > 0 || (action === 'switch' && (activeUsers == null || !selectedPlan))}>{busy ? 'Salvando…' : 'Confirmar'}</button>
        </div>
      </fieldset>
    </form>
  </Modal>
}
