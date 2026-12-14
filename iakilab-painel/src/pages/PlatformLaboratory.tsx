import { LaboratoryReportExport } from '../components/LaboratoryReportExport'
import { LaboratoryImages } from '../components/LaboratoryImages'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Heading, Panel } from '../components/common'
import { request } from '../services/api'
import { laboratoryProfileFields, laboratoryProfilePayload, type LaboratoryProfile } from './platform-catalog'
import { date } from '../data/demo'
import { MembershipActions, SubscriptionActions, type PlatformMember, type PlatformPeriod } from './PlatformLaboratoryActions'

type Registration = LaboratoryProfile & {
  name: string
  slug: string
  document: string | null
  active: boolean
  stockEnabled: boolean
}

type LaboratoryDetail = Registration & {
  memberships: PlatformMember[]
  subscriptions: PlatformPeriod[]
  currentSubscriptionId: string | null
  subscriptionEvents: {
    id: string
    action: string
    actor: { name: string }
    createdAt: string
    previous: { startsAt: string; expiresAt: string } | null
    next: { startsAt: string; expiresAt: string }
  }[]
  usage: { activeUsers: number; maxUsers: number | null; exceedsLimit: boolean }
}

const situations: Record<string, string> = {
  CURRENT: 'Vigente',
  EXPIRED: 'Vencida',
  SCHEDULED: 'Futura',
  LIMIT_EXCEEDED: 'Aguardando regularização do limite',
  CANCELED: 'Cancelada',
  CANCELLED: 'Cancelada',
}

const events: Record<string, string> = {
  create: 'Vínculo de plano', renew: 'Renovação', switch: 'Troca de plano',
  cancel: 'Cancelamento', reactivate: 'Reativação', adjustExpiry: 'Ajuste de vencimento',
}

export function PlatformLaboratory() {
  const { id } = useParams()
  return <LaboratoryDetailPage key={id} id={id!}/>
}

function LaboratoryDetailPage({ id }: { id: string }) {
  const path = '/laboratories/' + encodeURIComponent(id)
  const [params] = useSearchParams()
  const focusSubscription = params.get('secao') === 'assinatura'
  const [detail, setDetail] = useState<LaboratoryDetail>()
  const [registration, setRegistration] = useState<Registration>()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [revision, setRevision] = useState(0)
  const reload = () => setRevision((value) => value + 1)

  useEffect(() => {
    const controller = new AbortController()
    request<LaboratoryDetail>(path, { signal: controller.signal }).then((lab) => {
      setDetail(lab)
      setRegistration(lab)
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Falha ao carregar o laboratório.')
    })
    return () => controller.abort()
  }, [path, revision])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!registration || saving) return
    setSaving(true)
    setSaved(false)
    setError('')
    try {
      const updated = await request<Registration>(path, {
        method: 'PATCH',
        body: JSON.stringify({
          name: registration.name, slug: registration.slug, active: registration.active,
          stockEnabled: registration.stockEnabled === detail?.stockEnabled ? undefined : registration.stockEnabled,
          document: registration.document?.trim() || null,
          ...laboratoryProfilePayload(new FormData(event.currentTarget)),
        }),
      })
      setRegistration(updated)
      setDetail((previous) => previous && { ...previous, ...updated })
      setSaved(true)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Falha ao salvar o cadastro.')
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    if (detail && focusSubscription) document.getElementById('assinatura')?.scrollIntoView()
  }, [detail?.name, focusSubscription])

  const current = detail?.subscriptions.find(({ id }) => id === detail.currentSubscriptionId)

  return <>
    <Heading title={detail?.name ?? 'Laboratório'} description="Administração do laboratório"
      action={<Link className="button" to="/platform/laboratories">Voltar aos laboratórios</Link>}/>
    {error && <p className="error" role="alert">{error}</p>}
    {!detail && !error && <p role="status">Carregando laboratório…</p>}
    {detail && registration && <>
      <Panel title="Cadastro" subtitle={detail.active ? 'Cadastro ativo' : 'Cadastro suspenso'}>
        <form onSubmit={save}>
          <fieldset disabled={saving}>
            <label className="field">Nome<input required maxLength={200} value={registration.name}
              onChange={(event) => setRegistration({ ...registration, name: event.target.value })}/></label>
            <label className="field">Identificador<input required maxLength={80} value={registration.slug}
              onChange={(event) => setRegistration({ ...registration, slug: event.target.value })}/></label>
            <label className="field">Documento<input maxLength={32} value={registration.document ?? ''}
              onChange={(event) => setRegistration({ ...registration, document: event.target.value })}/></label>
            <div className="form-grid">
              {laboratoryProfileFields.map((field) => <label className="field" key={field.key}>{field.label}
                <input name={field.key} type={'type' in field ? field.type : 'text'}
                  min={'min' in field ? field.min : undefined} max={'max' in field ? field.max : undefined}
                  maxLength={'maxLength' in field ? field.maxLength : undefined}
                  step={'min' in field ? 'any' : undefined}
                  value={registration[field.key] ?? ''}
                  onChange={(event) => setRegistration({ ...registration, [field.key]: event.target.value })}/>
              </label>)}
              <LaboratoryImages avatarUrl={registration.avatarUrl} bannerUrl={registration.bannerUrl}/>
            </div>
            <label className="field">Situação cadastral<select value={registration.active ? 'active' : 'suspended'}
              onChange={(event) => setRegistration({ ...registration, active: event.target.value === 'active' })}>
              <option value="active">Ativo</option>
              <option value="suspended">Suspenso</option>
            </select></label>
            <label className="field">Estoque de reagentes e insumos
              <select value={registration.stockEnabled ? 'enabled' : 'disabled'}
                onChange={(event) => setRegistration({ ...registration, stockEnabled: event.target.value === 'enabled' })}>
                <option value="disabled">Desabilitado</option>
                <option value="enabled">Habilitado</option>
              </select>
            </label>
            <button className="button primary">Salvar cadastro</button>
          </fieldset>
        </form>
        {saved && <p role="status">Cadastro atualizado.</p>}
      </Panel>
      <LaboratoryReportExport id={id} name={detail.name}/>
      <Panel title="Equipe">
        <MembershipActions laboratoryId={id} members={detail.memberships} onSaved={reload}/>
      </Panel>
      <div id="assinatura"><Panel title="Assinatura" subtitle={current ? 'Plano vigente: ' + current.plan.name : 'Sem assinatura vigente'}>
        {detail.subscriptions.length === 0 ? <p>Nenhuma assinatura cadastrada.</p> :
          <div className="table-wrap"><table>
            <thead><tr><th>Plano</th><th>Início</th><th>Vencimento</th><th>Situação</th></tr></thead>
            <tbody>{detail.subscriptions.map((item) => <tr key={item.id}>
              <td>{item.plan.name}</td><td>{date(item.startsAt)}</td><td>{date(item.expiresAt)}</td>
              <td>{situations[item.situation] ?? item.situation}{item.situation === 'CURRENT' && item.cancelAtPeriodEnd && ' · Cancelamento programado'}</td>
            </tr>)}</tbody>
          </table></div>}
        {detail.subscriptionEvents.length > 0 && <>
          <h3>Histórico de operações</h3>
          <div className="table-wrap"><table>
            <thead><tr><th>Operação</th><th>Responsável</th><th>Data e hora</th><th>Vigência anterior</th><th>Nova vigência</th></tr></thead>
            <tbody>{detail.subscriptionEvents.map((entry) => <tr key={entry.id}>
              <td>{events[entry.action] ?? entry.action}</td><td>{entry.actor.name}</td>
              <td>{new Date(entry.createdAt).toLocaleString('pt-BR')}</td>
              <td>{entry.previous ? date(entry.previous.startsAt) + ' a ' + date(entry.previous.expiresAt) : '—'}</td>
              <td>{date(entry.next.startsAt)} a {date(entry.next.expiresAt)}</td>
            </tr>)}</tbody>
          </table></div>
        </>}
        <SubscriptionActions laboratoryId={id} periods={detail.subscriptions} activeUsers={detail.usage.activeUsers} onSaved={reload}/>
      </Panel></div>
      <Panel title="Uso">
        {detail.usage.exceedsLimit && <p role="status">Reduza os vínculos ativos para validar a vigência comercial deste plano.</p>}
        <p>Vínculos ativos: {detail.usage.activeUsers}{detail.usage.maxUsers == null
          ? (current ? ' · Ilimitado' : ' · Sem limite contratual vigente') : ' de ' + detail.usage.maxUsers}</p>
      </Panel>
    </>}
  </>
}
