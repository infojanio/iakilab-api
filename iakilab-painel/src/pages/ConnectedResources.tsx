import { useEffect, useState, type FormEvent } from 'react'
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
import { SampleForm } from '../components/SampleForm'
import { samplesService } from '../services/resources'
import { SampleLabels } from '../components/SampleLabels'
import { useAuth } from '../context/AuthContext'
import { ApiError, request } from '../services/api'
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
type Field = { key: string; label: string; type?: string; optional?: boolean }
const configs: Record<
  Resource,
  { title: string; columns: string[]; fields: Field[] }
> = {
  clients: {
    title: 'Clientes',
    columns: ['Cliente', 'Documento', 'Contato'],
    fields: [
      { key: 'name', label: 'Nome' },
      { key: 'document', label: 'Documento', optional: true },
      { key: 'phone', label: 'Telefone', optional: true },
      { key: 'email', label: 'E-mail', type: 'email', optional: true },
      { key: 'address', label: 'Endereço', optional: true },
    ],
  },
  samples: {
    title: 'Amostras',
    columns: ['Identificação', 'Tipo', 'Origem', 'Coleta', 'Situação'],
    fields: [],
  },
  laboratories: {
    title: 'Laboratórios',
    columns: ['Laboratório', 'Documento', 'Plano', 'Assinatura'],
    fields: [
      { key: 'name', label: 'Nome do laboratório' },
      { key: 'slug', label: 'Identificador (ex. labmoura)' },
      { key: 'document', label: 'Documento', optional: true },
    ],
  },
  plans: {
    title: 'Planos',
    columns: [
      'Plano',
      'Preço (R$)',
      'Usuários',
      'Laudos',
      'Armazenamento (GB)',
      'Situação',
    ],
    fields: [
      { key: 'name', label: 'Nome' },
      { key: 'price', label: 'Preço (R$)', type: 'number' },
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
  const [refresh, setRefresh] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [formError, setFormError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [sampleCode, setSampleCode] = useState('')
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
  function cells(row: Row): string[] {
    if ('subscriptionStatus' in row)
      return [
        row.name,
        row.document || '—',
        plans.find((p) => p.id === row.planId)?.name || '—',
        row.subscriptionStatus,
      ]
    if ('startsAt' in row) {
      const now = Date.now()
      const status =
        row.status === 'ACTIVE'
          ? now < Date.parse(row.startsAt)
            ? 'Programada'
            : now >= Date.parse(row.expiresAt)
              ? 'Vencida'
              : 'Ativa'
          : row.status
      return [
        labs.find((l) => l.id === row.laboratoryId)?.name || row.laboratoryId,
        plans.find((p) => p.id === row.planId)?.name || row.planId,
        date(row.startsAt),
        date(row.expiresAt),
        status,
      ]
    }
    if ('price' in row)
      return [
        row.name,
        row.price.toFixed(2),
        String(row.users),
        String(row.reports),
        String(row.storageGB),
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
    return [row.name, row.document || '—', row.email || row.phone || '—']
  }
  function open(row: Row | 'new') {
    setFormError('')
    setSuccess('')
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
    if (resource === 'laboratories' && !payload.document)
      delete payload.document
    if (resource === 'plans') {
      for (const key of ['users', 'reports', 'storageGB'])
        payload[key] = Number(payload[key])
      payload.active = form.has('active')
    }
    setSaving(true)
    setFormError('')
    try {
      await request(
        path +
          (editor === 'new' ? '' : '/' + encodeURIComponent(editor.id)) +
          scope,
        {
          method: editor === 'new' ? 'POST' : 'PATCH',
          body: JSON.stringify(payload),
        },
      )
      setEditor(null)
      setSuccess('Registro salvo.')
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
  }) : rows
  return (
    <>
      <Heading
        title={title}
        description="Consulte e gerencie os registros disponíveis para o seu perfil."
        action={
          canCreate && (
            <button className="button primary" onClick={() => open('new')}>
              Novo cadastro
            </button>
          )
        }
      />
      {success && <p role="status">{success}</p>}
      <Panel>
        {isSamples && (
          <div className="filters">
            <SearchBox
              value={sampleCode}
              onChange={setSampleCode}
              placeholder="Pesquisar pelo código da amostra"
            />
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
                  {editable && <th>Ações</th>}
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
                        {isSamples && i === 0 ? (
                          <Link
                            className="report-id"
                            to={base + '/samples/' + encodeURIComponent(row.id)}
                          >
                            {cell}
                          </Link>
                        ) : (
                          cell
                        )}
                      </td>
                    ))}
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
      {!isSamples && editor && (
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
                      : String(current ?? '')
                  const options =
                    resource === 'subscriptions'
                      ? field.key === 'laboratoryId'
                        ? labs
                        : field.key === 'planId'
                          ? plans
                          : null
                      : null
                  return (
                    <label className="field" key={field.key}>
                      {field.label}
                      {options ? (
                        <select name={field.key} required defaultValue="">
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
                          required={!field.optional}
                          type={field.type || 'text'}
                          min={field.type === 'number' ? 0 : undefined}
                          step={field.key === 'price' ? '0.01' : undefined}
                          defaultValue={initial}
                        />
                      )}
                    </label>
                  )
                })}
                {resource === 'plans' && (
                  <label>
                    <input
                      type="checkbox"
                      name="active"
                      defaultChecked={
                        editor === 'new' || (editor as PlanDTO).active !== false
                      }
                    />{' '}
                    Plano ativo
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
