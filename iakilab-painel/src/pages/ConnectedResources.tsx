import { ClientForm } from '../components/ClientForm'
import { documentMask, inferPersonType } from '../services/validation'
import { SubscriptionRowActions } from '../components/SubscriptionRowActions'
import { SubscriptionIndicators } from '../components/SubscriptionIndicators'
import { LaboratoryImages } from '../components/LaboratoryImages'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Printer } from 'lucide-react'
import {
  Heading,
  Panel,
  Modal,
  Empty,
  SearchBox,
  usePaths,
} from '../components/common'
import { formatBottleNumber } from '../services/collection-routes'
import { SampleForm } from '../components/SampleForm'
import { samplesService, type BottleLabel } from '../services/resources'
import { SampleLabels } from '../components/SampleLabels'
import { useAuth } from '../context/AuthContext'
import { ApiError, request } from '../services/api'
import { laboratoryProfileFields, laboratoryProfilePayload, periodEnd, subscriptionLabels } from './platform-catalog'
import { date } from '../data/demo'
import type {
  ClientDTO,
  SampleDTO,
  LaboratoryDTO,
  PlanDTO,
  SubscriptionDTO,
} from '../types/report'

type Resource =
  | 'clients'
  | 'samples'
  | 'laboratories'
  | 'plans'
  | 'subscriptions'
type Field = { key: string; label: string; type?: string; optional?: boolean; min?: number; max?: number; maxLength?: number }
const configs: Record<
  Resource,
  { title: string; columns: string[]; fields: Field[] }
> = {
  clients: {
    title: 'Clientes',
    columns: ['Cliente', 'Documento', 'Contato'],
    fields: [],
  },
  samples: {
    title: 'Amostras',
    columns: ['Identificação', 'Tipo', 'Origem', 'Coleta', 'Situação'],
    fields: [],
  },
  laboratories: {
    title: 'Laboratórios',
    columns: ['Laboratório', 'CNPJ', 'Cidade', 'Telefone', 'Cadastro', 'Plano', 'Assinatura'],
    fields: [
      { key: 'name', label: 'Nome do laboratório' },
      { key: 'slug', label: 'Identificador (ex. labmoura)' },
      { key: 'document', label: 'CPF / CNPJ', optional: true },
      ...laboratoryProfileFields.map((field) => ({ ...field, optional: true })),
    ],
  },
  plans: {
    title: 'Planos',
    columns: [
      'Plano',
      'Preço (R$)',
      'Duração',
      'Usuários',
      'Laudos',
      'Armazenamento (GB)',
      'Situação',
    ],
    fields: [
      { key: 'name', label: 'Nome' },
      { key: 'price', label: 'Preço (R$)', type: 'number' },
      { key: 'durationDays', label: 'Duração (dias)', type: 'number', min: 1, max: 36500 },
      { key: 'users', label: 'Limite de usuários', type: 'number' },
      { key: 'reports', label: 'Limite de laudos', type: 'number' },
      { key: 'storageGB', label: 'Armazenamento (GB)', type: 'number' },
    ],
  },
  subscriptions: {
    title: 'Assinaturas',
    columns: ['Laboratório', 'Plano', 'Início', 'Vencimento', 'Situação'],
    fields: [
      { key: 'laboratoryId', label: 'Laboratório' },
      { key: 'planId', label: 'Plano' },
      { key: 'startsAt', label: 'Início', type: 'date' },
      { key: 'expiresAt', label: 'Fim da vigência', type: 'date' },
    ],
  },
}
type Row = ClientDTO | SampleDTO | LaboratoryDTO | PlanDTO | SubscriptionDTO
export function ConnectedResources({ resource }: { resource: Resource }) {
  const { user } = useAuth()
  return (
    <ResourceTable
      key={JSON.stringify([user?.id, user?.laboratoryId, resource])}
      resource={resource}
    />
  )
}
function ResourceTable({ resource }: { resource: Resource }) {
  const { user } = useAuth()
  const { base } = usePaths()
  const isSamples = resource === 'samples'
  const [params, setParams] = useSearchParams()
  const queue = params.get('fila') || ''
  const scoped = resource === 'clients' || resource === 'samples'
  const scope =
    scoped && user?.laboratoryId
      ? '?laboratoryId=' + encodeURIComponent(user.laboratoryId)
      : ''
  const canCreate =
    user?.role === 'SUPER_ADMIN' ||
    resource === 'samples' ||
    (resource === 'clients' && user?.role === 'ADMIN')
  const path = '/' + resource
  const { title, columns, fields } = configs[resource]
  const [rows, setRows] = useState<Row[]>([])
  const [labs, setLabs] = useState<LaboratoryDTO[]>([])
  const [plans, setPlans] = useState<PlanDTO[]>([])
  const [editor, setEditor] = useState<Row | 'new' | null>(null)
  const [unlimitedLimits, setUnlimitedLimits] = useState<string[]>([])
  const [planDetail, setPlanDetail] = useState<PlanDTO>()
  const [initialAdmin, setInitialAdmin] = useState(false)
  const [initialPlan, setInitialPlan] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [formError, setFormError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [sampleCode, setSampleCode] = useState('')
  const [bottle,setBottle]=useState<BottleLabel>()
  const [bottleError,setBottleError]=useState('')
  const [bottlePending,setBottlePending]=useState(false)
  const lookupTerm=useRef('')
  const isBottleCode=/^F-\d{6,10}$/i.test(sampleCode.trim())
  async function findBottle(event:FormEvent) {
    event.preventDefault()
    if(!isBottleCode||bottlePending)return
    const query=sampleCode.trim()
    setBottlePending(true);setBottleError('');setBottle(undefined)
    try{
      const result=await samplesService.bottle(query,user?.laboratoryId)
      if(lookupTerm.current===query)setBottle(result)
    }catch(error){
      if(lookupTerm.current===query)setBottleError(error instanceof ApiError&&error.status===404?
        'Frasco indisponível no laboratório ativo.':'Não foi possível consultar o frasco.')
    }
    finally{setBottlePending(false)}
  }
  const [catalogSearch, setCatalogSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [planFilter, setPlanFilter] = useState('')
  const [planForNewPeriod, setPlanForNewPeriod] = useState('')
  const [periodStart, setPeriodStart] = useState('')
  const [periodExpiry, setPeriodExpiry] = useState('')
  const [selectedSamples, setSelectedSamples] = useState<string[]>([])
  const [printIds, setPrintIds] = useState<string[]>()
  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    Promise.all([
      request<Row[]>(path + scope),
      resource === 'subscriptions'
        ? request<LaboratoryDTO[]>('/laboratories')
        : Promise.resolve([]),
      resource === 'subscriptions' || resource === 'laboratories'
        ? request<PlanDTO[]>('/plans')
        : Promise.resolve([]),
    ])
      .then(([data, laboratories, catalog]) => {
        if (active) {
          setRows(data)
          setLabs(laboratories)
          setPlans(catalog)
          if (isSamples) {
            const available = new Set(data.map((row) => row.id))
            setSelectedSamples((previous) =>
              previous.filter((id) => available.has(id)),
            )
          }
        }
      })
      .catch((error) => {
        if (active) setLoadError(error.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [path, scope, resource, refresh, isSamples])
  const subscriptions = rows.filter((row): row is SubscriptionDTO => 'startsAt' in row)
  const subscriptionState = (row: SubscriptionDTO) => {
    const state = row.situation ?? row.status
    if (state === 'CANCELLED') return 'CANCELED'
    if (state === 'ACTIVE' || state === 'CURRENT') return row.cancelAtPeriodEnd ? 'CANCEL_PENDING' : 'CURRENT'
    return state
  }


  function cells(row: Row): string[] {
    if ('subscriptionStatus' in row)
      return [
        row.name, row.document || '—', row.city || '—', row.phone || '—',
        row.active === false ? 'Suspenso' : 'Ativo',
        plans.find((p) => p.id === row.planId)?.name || '—',
        subscriptionLabels[row.subscriptionStatus] ?? row.subscriptionStatus,
      ]
    if ('startsAt' in row) {
      const status = subscriptionState(row)
      return [
        labs.find((l) => l.id === row.laboratoryId)?.name || row.laboratoryId,
        plans.find((p) => p.id === row.planId)?.name || row.planId,
        date(row.startsAt),
        date(row.expiresAt),
        subscriptionLabels[status] ?? status,
      ]
    }
    if ('price' in row)
      return [
        row.name,
        row.price.toFixed(2),
        (row.durationDays ?? 30) + ' dias',
        row.users == null ? 'Ilimitado' : String(row.users),
        row.reports == null ? 'Ilimitado' : String(row.reports),
        row.storageGB == null ? 'Ilimitado' : String(row.storageGB),
        row.active ? 'Ativo' : 'Inativo',
      ]
    if ('collectedAt' in row)
      return [
        row.identification,
        row.type,
        row.origin,
        date(row.collectedAt),
        row.inspectionDecision ? row.status : 'Sem inspeção registrada',
      ]
    const type=row.personType??inferPersonType(row.document)
    return [[row.name,row.tradeName].filter(Boolean).join(' · '), (type?documentMask(row.document,type):row.document)||'—', row.email || row.phone || '—']
  }
  function setNewPeriodPlan(id: string) {
    setPlanForNewPeriod(id)
    if (periodStart) setPeriodExpiry(periodEnd(periodStart, plans.find((plan) => plan.id === id)?.durationDays ?? 30))
  }

  function setNewPeriodStart(start: string) {
    setPeriodStart(start)
    if (planForNewPeriod) setPeriodExpiry(periodEnd(start, plans.find((plan) => plan.id === planForNewPeriod)?.durationDays ?? 30))
  }

  function open(row: Row | 'new') {
    setFormError('')
    setSuccess('')
    setInitialAdmin(false)
    setInitialPlan(false)
    setPlanForNewPeriod('')
    setPeriodStart('')
    setPeriodExpiry('')
    setUnlimitedLimits(row !== 'new' && 'price' in row
      ? (['users', 'reports', 'storageGB'] as const).filter((key) => row[key] === null) : [])
    setEditor(row)
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor || saving) return
    const form = new FormData(event.currentTarget)
    const payload: Record<string, unknown> = Object.fromEntries(
      fields.map((field) => [
        field.key,
        String(form.get(field.key) ?? '').trim(),
      ]),
    )
    if (resource === 'laboratories') {
      Object.assign(payload, laboratoryProfilePayload(form), { active: form.has('laboratoryActive') })
      if (!payload.document) delete payload.document
      if (initialAdmin) payload.admin = { name: form.get('adminName'), email: form.get('adminEmail') }
      if (initialPlan) payload.subscription = {
        planId: form.get('initialPlanId'), startsAt: form.get('initialStartsAt'), expiresAt: form.get('initialExpiresAt'),
      }
    }
    if (resource === 'plans') {
      for (const key of ['durationDays', 'users', 'reports', 'storageGB'])
        payload[key] = Number(payload[key])
      const existing = editor !== 'new' && 'price' in editor ? editor : undefined
      if (existing?.storageBytes && payload.storageGB === existing.storageGB) {
        payload.storageBytes = existing.storageBytes
        delete payload.storageGB
      }
      for (const key of unlimitedLimits) {
        if (key === 'storageGB') {
          delete payload.storageGB
          payload.storageBytes = null
        } else payload[key] = null
      }
      payload.active = form.has('active')
    }
    setSaving(true)
    setFormError('')
    try {
      const result = await request<{ firstAccess?: string }>(
        path +
          (editor === 'new' ? '' : '/' + encodeURIComponent(editor.id)) +
          scope,
        {
          method: editor === 'new' ? 'POST' : 'PATCH',
          body: JSON.stringify(payload),
        },
      )
      setEditor(null)
      setSuccess(result?.firstAccess === 'FAILED'
        ? 'Laboratório cadastrado. Abra o detalhe para reenviar o link ao administrador.'
        : 'Registro salvo.')
      setRefresh((value) => value + 1)
    } catch (error) {
      setFormError(
        error instanceof ApiError && error.status === 409
          ? 'Os dados conflitam com um registro ou período existente. Confira o cadastro antes de tentar novamente.'
          : error instanceof Error
            ? error.message
            : 'Não foi possível salvar.',
      )
    } finally {
      setSaving(false)
    }
  }
  const editable =
    (resource === 'plans' ||
      resource === 'clients' ||
      resource === 'samples') &&
    canCreate
  const catalog = resource === 'laboratories' || resource === 'subscriptions' || resource === 'plans'
  const catalogTerm = catalogSearch.trim().toLocaleLowerCase('pt-BR')
  function matchesCatalog(row: Row) {
    if (!catalog) return true
    const lab = 'startsAt' in row ? labs.find(({ id }) => id === row.laboratoryId)
      : 'subscriptionStatus' in row ? row : undefined
    const status = 'startsAt' in row ? subscriptionState(row)
      : ('active' in row && row.active === false) ? 'INACTIVE' : 'ACTIVE'
    const searchValues = [...cells(row), lab?.city, lab?.document, lab?.phone].filter(Boolean).join(' ').toLocaleLowerCase('pt-BR')
    const documentDigits = lab?.document?.replace(/\D/g, '')
    const normalizedTerm = catalogTerm.replace(/\D/g, '')
    const matchDocument = normalizedTerm.length > 0 && /^[\d./ -]+$/.test(catalogTerm) && documentDigits?.includes(normalizedTerm)
    return (searchValues.includes(catalogTerm) || matchDocument) &&
      (!statusFilter || status === statusFilter) &&
      (!planFilter || ('planId' in row && row.planId === planFilter))
  }
  const search = sampleCode.trim().toLowerCase()
  const visibleRows = isSamples ? rows.filter(row => {
    if (!('collectedAt' in row) || (search && !row.identification.toLowerCase().includes(search))) return false
    switch (queue) {
      case 'recebimento': return Boolean(row.collectedAt && !row.inspectionDecision)
      case 'analise': return Boolean(row.analysisStartedAt && row.analysisResult == null &&
        (row.inspectionDecision === 'ACCEPTED' || row.inspectionDecision === 'ACCEPTED_WITH_RESERVATION'))
      case 'recoleta': return row.inspectionDecision === 'REJECTED' && !row.recollectionResolvedAt
      default: return true
    }
  }) : rows.filter(matchesCatalog)
  return (
    <>
      <Heading
        title={title}
        description="Consulte e gerencie os registros disponíveis para o seu perfil."
        action={
          canCreate && (
            <button className="button primary" onClick={() => open('new')}>
              {resource === 'laboratories' ? 'Novo laboratório' : resource === 'plans' ? 'Novo plano' : resource === 'subscriptions' ? 'Nova assinatura' : resource==='clients'?'Novo cliente':'Novo cadastro'}
            </button>
          )
        }
      />
      {success && <p role="status">{success}</p>}
      {resource === 'subscriptions' && !loading && !loadError && <SubscriptionIndicators
        laboratories={labs.length}
        active={subscriptions.filter((row) => ['CURRENT', 'ACTIVE', 'CANCEL_PENDING'].includes(subscriptionState(row))).length}
        canceled={subscriptions.filter((row) => subscriptionState(row) === 'CANCELED').length}
        expired={subscriptions.filter((row) => subscriptionState(row) === 'EXPIRED').length}
      />}
      <Panel>
        {catalog && <div className="filters">
          <SearchBox value={catalogSearch} onChange={setCatalogSearch} placeholder={
            resource === 'plans' ? 'Buscar plano' : 'Buscar laboratório, cidade ou CNPJ'
          }/>
          <label className="field">Situação<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="">Todas</option>
            {resource === 'subscriptions'
              ? ['CURRENT', 'CANCEL_PENDING', 'SCHEDULED', 'CANCELED', 'EXPIRED', 'LIMIT_EXCEEDED', 'TRIALING'].map((key) =>
                <option key={key} value={key}>{subscriptionLabels[key]}</option>)
              : <><option value="ACTIVE">Ativo</option><option value="INACTIVE">Inativo</option></>}
          </select></label>
          {resource === 'subscriptions' && <label className="field">Plano<select value={planFilter}
            onChange={(event) => setPlanFilter(event.target.value)}>
            <option value="">Todos os planos</option>
            {plans.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>}
        </div>}
        {isSamples && (
          <div className="filters">
            <form className="bottle-search" onSubmit={findBottle}>
              <SearchBox value={sampleCode} onChange={value=>{
                lookupTerm.current=value.trim();setSampleCode(value);setBottle(undefined);setBottleError('')
              }} placeholder="Código da amostra ou do frasco"/>
              {isBottleCode&&<button className="button" disabled={bottlePending}>
                {bottlePending?'Localizando…':'Localizar frasco'}
              </button>}
            </form>
            <label className="field">Fila
              <select value={['recebimento','analise','recoleta'].includes(queue) ? queue : ''} onChange={event => {
                const next = new URLSearchParams(params)
                if (event.target.value) next.set('fila', event.target.value)
                else next.delete('fila')
                setParams(next)
              }}>
                <option value="">Todas as amostras</option>
                <option value="recebimento">Aguardando recebimento</option>
                <option value="analise">Em análise</option>
                <option value="recoleta">Recoletas pendentes</option>
              </select>
            </label>
            <button
              className="button"
              disabled={
                loading || Boolean(loadError) || !selectedSamples.length
              }
              onClick={() => setPrintIds(selectedSamples)}
            >
              <Printer size={16} />
              Imprimir etiquetas
              {selectedSamples.length ? ` (${selectedSamples.length})` : ''}
            </button>
            {selectedSamples.length > 0 && (
              <button
                className="text-button"
                onClick={() => setSelectedSamples([])}
              >
                Limpar seleção
              </button>
            )}
            {bottleError&&<p className="error" role="alert">{bottleError}</p>}
            {bottle&&<div className="bottle-lookup-result" role="status">
              <strong>{bottle.code} · Amostra {bottle.identification} · Frasco {formatBottleNumber(bottle.bottleNumber)}</strong>
              {bottle.purpose&&<span>{bottle.purpose}</span>}
              {bottle.collected?<Link className="button" to={base+'/samples/'+bottle.sampleId+'?'+new URLSearchParams({frasco:bottle.code})+'#inspecao'}>
                Abrir inspeção da amostra
              </Link>:<><span>Frasco previsto, aguardando registro de coleta.</span>
                <Link className="button" to={base+'/collection-routes/'+bottle.routeId}>Abrir rota</Link></>}
            </div>}
          </div>
        )}
        {loading ? (
          <p role="status">Carregando…</p>
        ) : loadError ? (
          <p role="alert">
            {loadError}{' '}
            <button onClick={() => setRefresh((value) => value + 1)}>
              Tentar novamente
            </button>
          </p>
        ) : visibleRows.length === 0 ? (
          <Empty
            description={
              isSamples && (search || queue)
                ? 'Nenhuma amostra corresponde aos filtros.'
                : undefined
            }
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {isSamples && <th>Selecionar</th>}
                  {columns.map((column) => (
                    <th key={column}>{column}</th>
                  ))}
                  {(editable || resource === 'subscriptions' || resource === 'laboratories') && <th>Ações</th>}
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr key={row.id}>
                    {isSamples && 'collectedAt' in row && (
                      <td>
                        <input
                          type="checkbox"
                          aria-label={
                            'Selecionar amostra ' + row.identification
                          }
                          checked={selectedSamples.includes(row.id)}
                          onChange={(event) => {
                            const checked = event.target.checked
                            setSelectedSamples((previous) =>
                              checked
                                ? [...previous, row.id]
                                : previous.filter((id) => id !== row.id),
                            )
                          }}
                        />
                      </td>
                    )}
                    {cells(row).map((cell, i) => (
                      <td key={columns[i]}>
                        {(isSamples || resource === 'laboratories') && i === 0 ? (
                          <Link
                            className="report-id"
                            to={base + path + '/' + encodeURIComponent(row.id)}
                          >
                            {'subscriptionStatus' in row && row.avatarUrl && <img className="avatar" src={row.avatarUrl} alt="" loading="lazy"/>}
                            {cell}
                          </Link>
                        ) : resource === 'plans' && i === 0 && 'price' in row ? (
                          <button type="button" className="text-button" onClick={() => setPlanDetail(row)}>{cell}</button>
                        ) : cell}
                      </td>
                    ))}
                    {'subscriptionStatus' in row && <td>
                      <Link className="button small" to={base + '/laboratories/' + row.id}>Gerenciar cadastro</Link>
                    </td>}
                    {'startsAt' in row && <td>
                      <SubscriptionRowActions subscription={row} plans={plans}
                        laboratory={labs.find(({ id }) => id === row.laboratoryId)?.name ?? row.laboratoryId}
                        onSaved={(message) => { setSuccess(message); setRefresh((value) => value + 1) }}/>
                    </td>}
                    {editable && (
                      <td>
                        <button
                          className="button small"
                          onClick={() => open(row)}
                        >
                          Editar
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {isSamples && printIds && (
        <SampleLabels
          ids={printIds}
          laboratoryId={user?.laboratoryId}
          onClose={() => setPrintIds(undefined)}
        />
      )}
      {isSamples && editor && (
        <SampleForm
          sample={editor !== 'new' && 'collectedAt' in editor ? editor : undefined}
          onClose={() => setEditor(null)}
          onSave={async (fields) => {
            if (editor === 'new') await samplesService.create(fields, user?.laboratoryId)
            else await samplesService.update(editor.id, fields, user?.laboratoryId)
            setSuccess('Registro salvo.')
            setRefresh((value) => value + 1)
          }}
        />
      )}
      {planDetail && (
        <Modal title={planDetail.name} onClose={() => setPlanDetail(undefined)}>
          <p>Oferta {planDetail.active === false ? 'inativa' : 'ativa'}</p>
          <dl>
            <dt>Preço</dt><dd>R$ {planDetail.price.toFixed(2)}</dd>
            <dt>Duração</dt><dd>{planDetail.durationDays ?? 30} dias</dd>
            <dt>Usuários</dt><dd>{planDetail.users ?? 'Ilimitado'}</dd>
            <dt>Laudos</dt><dd>{planDetail.reports ?? 'Ilimitado'}</dd>
            <dt>Armazenamento</dt><dd>{planDetail.storageBytes ? BigInt(planDetail.storageBytes).toLocaleString('pt-BR') + ' bytes' : planDetail.storageGB == null ? 'Ilimitado' : planDetail.storageGB + ' GB'}</dd>
          </dl>
        </Modal>
      )}
      {resource==='clients' && canCreate && editor && (
        <ClientForm key={editor==='new'?'new':editor.id} scope={scope}
          client={editor==='new'?undefined:editor as ClientDTO} clients={rows as ClientDTO[]}
          onOpen={open} onClose={()=>setEditor(null)} onSaved={()=>{
            setSuccess(editor==='new'?'Cliente cadastrado com sucesso.':'Cliente atualizado com sucesso.')
            setEditor(null)
            setRefresh(value=>value+1)
          }}/>
      )}
      {!isSamples && resource!=='clients' && editor && (
        <Modal
          title={editor === 'new' ? 'Novo cadastro' : 'Editar cadastro'}
          onClose={() => {
            if (!saving) setEditor(null)
          }}
        >
          <form onSubmit={submit}>
            <fieldset disabled={saving}>
              <div className="form-grid">
                {fields.map((field) => {
                  const current =
                    editor === 'new'
                      ? undefined
                      : (editor as unknown as Record<string, unknown>)[
                          field.key
                        ]
                  const initial = Array.isArray(current)
                    ? current.join('\n')
                    : field.type === 'date'
                      ? String(current ?? '').slice(0, 10)
                      : String(current ?? (field.key === 'durationDays' ? 30 : ''))
                  const options =
                    resource === 'subscriptions'
                      ? field.key === 'laboratoryId'
                        ? labs
                        : field.key === 'planId'
                          ? plans
                          : null
                      : null
                  return (
                    <div key={field.key}>
                    <label className="field">
                      {field.label}
                      {options ? (
                        <select name={field.key} required defaultValue="" onChange={field.key === 'planId' ? (event) => {
                          setNewPeriodPlan(event.target.value)
                        } : undefined}>
                          <option value="">Selecione</option>
                          {options
                            .filter((option) => option.active !== false)
                            .map((option) => (
                              <option key={option.id} value={option.id}>
                                {option.name}
                              </option>
                            ))}
                        </select>
                      ) : (
                        <input
                          name={field.key}
                          required={!field.optional && !unlimitedLimits.includes(field.key)}
                          disabled={unlimitedLimits.includes(field.key)}
                          type={field.type || 'text'}
                          min={field.min ?? (field.type === 'number' ? 0 : undefined)}
                          max={field.max}
                          maxLength={field.maxLength}
                          {...(resource === 'subscriptions' && field.type === 'date' ? field.key === 'startsAt'
                            ? { value: periodStart, onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
                              setNewPeriodStart(event.target.value)
                            } }
                            : { value: periodExpiry, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setPeriodExpiry(event.target.value) }
                            : { defaultValue: initial })}
                          step={field.key === 'price' ? '0.01' : ['storageGB', 'latitude', 'longitude'].includes(field.key) ? 'any' : undefined}
                        />
                      )}
                    </label>
                    {resource === 'plans' && ['users', 'reports', 'storageGB'].includes(field.key) && (
                      <label><input type="checkbox" checked={unlimitedLimits.includes(field.key)}
                        onChange={(event) => setUnlimitedLimits((limits) => event.target.checked
                          ? [...limits, field.key] : limits.filter((key) => key !== field.key))}/>
                        Ilimitado
                      </label>
                    )}
                    </div>
                  )
                })}
                {resource === 'laboratories' && editor === 'new' && <>
                  <LaboratoryImages/>
                  <label><input type="checkbox" name="laboratoryActive" defaultChecked/> Cadastro ativo</label>
                  <label><input type="checkbox" checked={initialAdmin} onChange={(event) => setInitialAdmin(event.target.checked)}/> Incluir ADMIN inicial</label>
                  {initialAdmin && <>
                    <label className="field">Nome do administrador<input name="adminName" required maxLength={200}/></label>
                    <label className="field">E-mail do administrador<input name="adminEmail" type="email" required/></label>
                  </>}
                  <label><input type="checkbox" checked={initialPlan} onChange={(event) => setInitialPlan(event.target.checked)}/> Incluir plano inicial</label>
                  {initialPlan && <>
                    <label className="field">Plano<select name="initialPlanId" value={planForNewPeriod} onChange={(event) => setNewPeriodPlan(event.target.value)} required>
                      <option value="">Selecione</option>
                      {plans.filter(({ active }) => active !== false).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                    </select></label>
                    <label className="field">Início<input name="initialStartsAt" type="date" required value={periodStart} onChange={(event) => setNewPeriodStart(event.target.value)}/></label>
                    <label className="field">Vencimento<input name="initialExpiresAt" type="date" required value={periodExpiry} onChange={(event) => setPeriodExpiry(event.target.value)}/></label>
                  </>}
                </>}
                {resource === 'plans' && (
                  <label>
                    <input
                      type="checkbox"
                      name="active"
                      defaultChecked={
                        editor === 'new' || (editor as PlanDTO).active !== false
                      }
                    />{' '}
                    Disponível para novas contratações
                  </label>
                )}
              </div>
              {formError && (
                <p className="error" role="alert">
                  {formError}
                </p>
              )}
              <button className="button primary" type="submit">
                {saving ? 'Salvando…' : 'Salvar'}
              </button>
            </fieldset>
          </form>
        </Modal>
      )}
    </>
  )
}

type Member = {
  id: string
  name: string
  email: string
  role: string
  active: boolean
}
export function ConnectedMembers() {
  const { user } = useAuth()
  return <MembersTable key={JSON.stringify([user?.id, user?.laboratoryId])} />
}
function MembersTable() {
  const { user } = useAuth()
  const platform = user?.role === 'SUPER_ADMIN'
  const available = platform || user?.role === 'ADMIN'
  const [labs, setLabs] = useState<LaboratoryDTO[]>([])
  const [lab, setLab] = useState('')
  const selected = platform ? lab : user?.laboratoryId
  const [result, setResult] = useState<{
    lab: string
    members?: Member[]
    error?: string
  }>()
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [editingMember, setEditingMember] = useState<Member>()
  const [deletingMember, setDeletingMember] = useState<Member>()
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!platform) return
    let active = true
    request<LaboratoryDTO[]>('/laboratories')
      .then((rows) => {
        if (active) setLabs(rows.filter((row) => row.active !== false))
      })
      .catch((error) => {
        if (active) setError(error.message)
      })
    return () => {
      active = false
    }
  }, [platform])
  useEffect(() => {
    if (!selected || !available) return
    let active = true
    request<{ users: Member[] }>(
      '/users?laboratoryId=' + encodeURIComponent(selected),
    )
      .then((data) => {
        if (active) setResult({ lab: selected, members: data.users })
      })
      .catch((error) => {
        if (active) setResult({ lab: selected, error: error.message })
      })
    return () => {
      active = false
    }
  }, [selected, available, revision])
  async function saveUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form))
    const password = form.elements.namedItem('password') as HTMLInputElement
    setFormError('')
    if (new TextEncoder().encode(password.value).length > 72) {
      password.value = ''
      setFormError('A senha deve ter no máximo 72 bytes.')
      return
    }
    setSaving(true)
    try {
      if (editingMember) {
        data.laboratoryId = lab
        if (!password.value) delete data.password
      }
      const saved = await request<{ name: string; laboratoryId: string }>(
        editingMember ? '/users/' + editingMember.id : '/users',
        {
          method: editingMember ? 'PATCH' : 'POST',
          body: JSON.stringify(data),
        },
      )
      setLab(saved.laboratoryId)
      setResult(undefined)
      setRevision((value) => value + 1)
      setConfirmation(`${saved.name} foi ${editingMember ? 'atualizado' : 'cadastrado'} com sucesso.`)
      setEditing(false)
    } catch (error) {
      password.value = ''
      setFormError(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar o usuário.',
      )
    } finally {
      setSaving(false)
    }
  }
  async function removeUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || !deletingMember) return
    setFormError('')
    setSaving(true)
    try {
      await request('/users/' + deletingMember.id + '?laboratoryId=' + encodeURIComponent(lab), {
        method: 'DELETE',
      })
      setResult(undefined)
      setRevision((value) => value + 1)
      setConfirmation(`${deletingMember.name} foi excluído com sucesso.`)
      setDeletingMember(undefined)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Não foi possível excluir o usuário.')
    } finally {
      setSaving(false)
    }
  }
  const current = result?.lab === selected ? result : undefined
  return (
    <>
      <Heading
        title="Usuários"
        description="Consulte os vínculos e perfis por laboratório."
        action={
          platform && (
            <button
              className="button primary"
              disabled={!labs.length}
              onClick={() => {
                setFormError('')
                setConfirmation('')
                setEditingMember(undefined)
                setEditing(true)
              }}
            >
              Novo usuário
            </button>
          )
        }
      />
      {confirmation && <p role="status">{confirmation}</p>}
      {editing && platform && (
        <Modal
          title={editingMember ? 'Editar usuário' : 'Novo usuário'}
          onClose={() => {
            if (!saving) setEditing(false)
          }}
        >
          <form onSubmit={saveUser}>
            <fieldset disabled={saving}>
              <div className="form-grid">
                <label className="field">
                  Nome
                  <input
                    name="name"
                    defaultValue={editingMember?.name}
                    autoComplete="name"
                    required
                    maxLength={200}
                  />
                </label>
                <label className="field">
                  E-mail
                  <input
                    name="email"
                    defaultValue={editingMember?.email}
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                  />
                </label>
                <label className="field">
                  Perfil
                  <select name="role" defaultValue={editingMember?.role ?? ''} required>
                    <option value="">Selecione</option>
                    <option value="ADMIN">ADMIN</option>
                    <option value="ANALISTA">ANALISTA</option>
                  </select>
                </label>
                <label className="field">
                  Laboratório
                  <select name="laboratoryId" defaultValue={lab} disabled={Boolean(editingMember)} required>
                    <option value="">Selecione</option>
                    {labs.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  {editingMember ? 'Nova senha (opcional)' : 'Senha inicial'}
                  <input
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    minLength={6}
                    maxLength={72}
                    required={!editingMember}
                  />
                  <small>
                    Use pelo menos 6 caracteres e no máximo 72 bytes.
                  </small>
                </label>
              </div>
              {formError && (
                <p className="error" role="alert">
                  {formError}
                </p>
              )}
              <div className="form-footer">
                <button
                  className="button"
                  type="button"
                  onClick={() => setEditing(false)}
                >
                  Cancelar
                </button>
                <button className="button primary" type="submit">
                  {saving ? 'Salvando…' : 'Salvar'}
                </button>
              </div>
            </fieldset>
          </form>
        </Modal>
      )}
      {deletingMember && platform && (
        <Modal title="Excluir usuário" onClose={() => {
          if (!saving) setDeletingMember(undefined)
        }}>
          <form onSubmit={removeUser}>
            <fieldset disabled={saving}>
              <p>Excluir <strong>{deletingMember.name}</strong> ({deletingMember.email})?</p>
              <p>O usuário perderá acesso a todos os laboratórios vinculados.</p>
              {formError && <p className="error" role="alert">{formError}</p>}
              <div className="form-footer">
                <button className="button" type="button" onClick={() => setDeletingMember(undefined)}>Cancelar</button>
                <button className="button primary" type="submit">{saving ? 'Excluindo…' : 'Excluir usuário'}</button>
              </div>
            </fieldset>
          </form>
        </Modal>
      )}
      {!available ? (
        <p>Esta consulta requer acesso administrativo.</p>
      ) : (
        <Panel>
          {platform && (
            <label className="field">
              Laboratório
              <select
                value={lab}
                onChange={(event) => {
                  setResult(undefined)
                  setLab(event.target.value)
                }}
              >
                <option value="">Selecione</option>
                {labs.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          {selected &&
            (current?.error ? (
              <p role="alert">{current.error}</p>
            ) : !current?.members ? (
              <p role="status">Carregando usuários…</p>
            ) : current.members.length === 0 ? (
              <Empty />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Nome</th>
                      <th>E-mail</th>
                      <th>Perfil</th>
                      {platform && <th>Laboratório</th>}
                      <th>Situação</th>
                      {platform && <th>Ações</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {current.members.map((member) => (
                      <tr key={member.id}>
                        <td>{member.name}</td>
                        <td>{member.email}</td>
                        <td>{member.role}</td>
                        {platform && (
                          <td>
                            {labs.find((row) => row.id === selected)?.name}
                          </td>
                        )}
                        <td>{member.active ? 'Ativo' : 'Inativo'}</td>
                        {platform && (
                          <td>
                            <button className="button" onClick={() => {
                              setConfirmation('')
                              setFormError('')
                              setEditingMember(member)
                              setEditing(true)
                            }}>Editar</button>
                            <button className="button" onClick={() => {
                              setConfirmation('')
                              setFormError('')
                              setDeletingMember(member)
                            }}>Excluir</button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
        </Panel>
      )}
    </>
  )
}
