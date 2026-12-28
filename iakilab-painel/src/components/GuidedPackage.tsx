import { Fragment } from 'react'
import { groupOf } from '../services/analysis-setup'
import { ProcedurePicker } from './ProcedurePicker'
import { analyticalLabel, compatibleProcedure, form } from '../services/analytical'
import type { BenchField } from '../services/bench'
import { useEffect, useState } from 'react'
import { pilots, starterPackages } from '../services/pilots'
import {
  compose,
  outputs,
  packageItem,
  type BenchView,
  type Method,
  type PackageDefinition,
} from '../services/bench'
import { Modal } from './common'

type Row = {
  edition?: string
  condition?: string
  expression?: string
  source?: string
  group: string
  key: string
  method?: string
  format?: string
  excluded?: boolean
  optional?: boolean
  operator?: string
  criterion?: string
  lower?: string
  upper?: string
}
type Draft = {
  potability?: boolean
  stage?: string
  previousId?: string
  validFrom?: string
  validUntil?: string
  schema?: number
  step: number
  origin: string
  purpose: string
  name: string
  context: string
  source: string
  model: string
  rows: Row[]
}
const blank: Draft = {
  schema: 2,
  step: 1,
  origin: '',
  purpose: '',
  name: '',
  context: '',
  source: '',
  model: '',
  rows: [],
}
const pending = 'Critério ainda não confirmado'
const none = 'Sem comparação aplicável'
const describe = (m: Method) => m.definition.name + ' · v' + m.version
export function GuidedPackage({
  matrix,
  lab,
  templates,
  methods,
  busy,
  error,
  send,
  configure,
  batch,
  revision,
  initialTemplate,
  initialPilot,
}: {
  revision?: BenchView['packages'][number]
  initialPilot?: (typeof pilots)[number]
  initialTemplate?: BenchView['templates'][number]
  batch: (template: Method['definition'], fields: BenchField[]) => void
  configure: (field: BenchField, code: string, existing?: Method) => void
  packages: BenchView['packages']
  matrix: PackageDefinition['matrix']
  lab: string
  templates: BenchView['templates']
  methods: Method[]
  busy: boolean
  error: string
  send: (body: object) => Promise<unknown>
}) {
  const storage = 'bench-service:' + lab + ':' + matrix
  const [draft, set] = useState<Draft>()
  const [saved, save] = useState<string | null>(() => localStorage.getItem(storage))
  const d = draft ?? blank
  const patch = (changes: Partial<Draft>) => set({ ...d, ...changes })
  const change = (row: Row, changes: Partial<Row>) =>
    patch({ rows: d.rows.map((r) => (r === row ? { ...r, ...changes } : r)) })
  const fields = templates.flatMap((t) => t.serviceFields ?? t.fields)
  const signature = (f: BenchField) => JSON.stringify([f.unit, f.expression, f.volume])
  function formats(key: string) {
    const base = fields.find((f) => f.key === key)
    const list = [...fields, ...methods.filter((m) => m.stage !== 'ARCHIVED').flatMap(outputs)].filter(
      (f) =>
        f.key === key &&
        (!base ||
          (base.group === 'BACTERIOLOGICAL' &&
            f.group === 'BACTERIOLOGICAL' &&
            ['PRESENCE', 'NMP', 'UFC'].includes(f.expression ?? '')) ||
          (base.expression === 'LIMIT' && f.expression === 'NUMERIC' && base.unit === f.unit) ||
          compatibleProcedure(base, f)),
    )
    return list.filter((f, i) => list.findIndex((t) => signature(t) === signature(f)) === i)
  }
  const target = (r: Row) => formats(r.key).find((f) => !r.format || signature(f) === r.format)
  function options(r: Row) {
    const expected = target(r)
    return methods.filter((m) => expected && outputs(m).some((f) => compatibleProcedure(expected, f)))
  }
  const available = (r: Row) =>
    options(r).filter(
      (m) =>
        m.stage === 'APPROVED' &&
        !(
          r.key === 'ph' &&
          /^(?:SME?WW\s*)?4500\s*[-–]?\s*B\b/i.test(
            outputs(m)
              .find((f) => f.key === r.key)
              ?.method?.trim() || '',
          )
        ) &&
        (m.definition.kind === 'SOIL' ||
          !!outputs(m)
            .find((f) => f.key === r.key)
            ?.method?.trim()),
    )
  const method = (r: Row) => available(r).find((m) => m.id === r.method)
  const field = (r: Row) => {
    const m = method(r)
    return m ? outputs(m).find((f) => f.key === r.key) : target(r)
  }
  const reset = { operator: undefined, criterion: undefined, lower: undefined, upper: undefined }
  function resume() {
    const loaded = JSON.parse(saved!) as Draft
    set({
      ...loaded,
      schema: 2,
      step: loaded.schema === 2 ? loaded.step : loaded.step === 1 ? 1 : loaded.step + 1,
      rows: loaded.rows.map((r) => {
        const list = available(r)
        return !r.method && list.length === 1 ? { ...r, method: list[0].id } : r
      }),
    })
  }
  const selected = d.rows.filter((r) => !r.excluded)
  const covered = selected.filter(method).length
  const model = [...starterPackages, ...pilots].find((p) => p.name === d.model)
  const match = (p: (typeof pilots)[number]) => {
    const text = (d.origin + ' ' + d.purpose).toLowerCase()
    const hit = p.match.exec(text)
    return hit ? text.slice(hit.index).split(/[,.;]/)[0].trim() : undefined
  }
  const models = [...starterPackages, ...pilots]
    .filter((p) => p.matrix === matrix)
    .sort((a, b) => Number(!!match(b)) - Number(!!match(a)))
  function choose(p?: (typeof pilots)[number]) {
    const rows = p?.rows ?? []
    patch({
      step: 2,
      name: p?.name || '',
      purpose: p?.name || '',
      potability: !!p && /tratada|consumo humano/i.test(p.name),
      stage: '',
      model: p?.name ?? '',
      source: p?.source ?? '',
      context: '',
      rows: rows.map((r) => {
        const list = available(r)
        return { ...r, method: list.length === 1 ? list[0].id : undefined }
      }),
    })
  }
  const panels = templates.filter((t) => t.definition.reportPanel && t.definition.parameters?.length)
  function loadPanel(template: BenchView['templates'][number]) {
    const params = template.definition.parameters!
    patch({
      step: 2,
      purpose: template.definition.name,
      potability: false,
      stage: '',
      model: '',
      context: '',
      source: '',
      name: d.name || template.definition.name,
      rows: params.map((f) => {
        const row = { key: f.key, group: groupOf(f), format: signature(f) }
        const list = available(row)
        return { ...row, method: list.length === 1 ? list[0].id : undefined }
      }),
    })
  }
  useEffect(() => {
    if (revision) {
      const def = revision.definition
      const rows = def.items
        .flatMap((item) =>
          item.parameters.map((param) => {
            const f = formats(param.key).find(
              (v) => v.unit === param.unit && (v.expression || '') === param.expression,
            )
            const c = param.criterion
            return {
              key: param.key,
              method: item.methodId,
              format: f ? signature(f) : 'unavailable',
              group: param.reportGroup || 'Adicionais',
              optional: !param.required,
              position: param.position,
              operator: c?.operator || (param.reference === none ? none : undefined),
              lower: c?.lower,
              upper: c?.upper,
              criterion: c?.item,
              ...c?.basis,
            }
          }),
        )
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      set({
        ...blank,
        step: 2,
        name: def.name,
        purpose: def.purpose,
        source: def.source,
        context: def.context || '',
        stage: def.origin,
        potability: def.potability,
        model: def.model || '',
        previousId: revision.id,
        validFrom: def.validFrom,
        validUntil: def.validUntil,
        rows,
      })
    } else if (initialPilot) choose(initialPilot)
    else if (initialTemplate) loadPanel(initialTemplate)
  }, [initialPilot, initialTemplate, revision])
  function add(key: string) {
    if (key) {
      const row = { group: 'Adicionais', key }
      const list = available(row)
      patch({ rows: [...d.rows, { ...row, method: list.length === 1 ? list[0].id : undefined }] })
    }
  }
  function rule(r: Row) {
    const operator = r.operator
    if (
      !operator ||
      [pending, none].includes(operator) ||
      !d.context.trim() ||
      !d.source.trim() ||
      !r.criterion?.trim()
    )
      return
    const lower = ['Mínimo', 'Faixa'].includes(operator) ? r.lower || '' : undefined
    const upper = ['Máximo', 'Faixa'].includes(operator) ? r.upper || '' : undefined
    if ([lower, upper].some((v) => v !== undefined && !/^-?\d{1,9}([.,]\d{1,12})?$/.test(v))) return
    if (lower && upper && Number(lower.replace(',', '.')) > Number(upper.replace(',', '.'))) return
    if (!r.edition?.trim() || !r.expression?.trim() || !r.condition?.trim()) return
    return {
      operator,
      lower,
      upper,
      item: r.criterion.trim(),
      basis: {
        source: r.source?.trim() || d.source.trim(),
        edition: r.edition,
        condition: r.condition,
        expression: r.expression,
        unit: field(r)?.unit || '',
      },
    }
  }
  function criterion(r: Row) {
    const c = rule(r)
    return c
      ? [c.operator, c.lower, c.upper, c.item].filter(Boolean).join(' ')
      : r.operator === none
        ? none
        : pending
  }
  const items: PackageDefinition['items'] = []
  for (const r of selected) {
    const m = method(r),
      f = field(r)
    if (!m || !f) continue
    let item = items.find((i) => i.methodId === m.id)
    if (!item) {
      item = { ...packageItem(m.definition.name, m), parameters: [] }
      items.push(item)
    }
    item.parameters.push({
      ...compose([f])[0],
      analyticalMethod: f.method?.trim() || undefined,
      position: selected.indexOf(r),
      required: !r.optional,
      reportGroup: r.group,
      reference: criterion(r),
      criterion: rule(r),
    })
    item.required = item.parameters.some((p) => p.required)
  }
  const conflict = new Set(items.map((i) => i.familyId)).size !== items.length
  const source = d.source.trim()
  const blocked =
    selected.some((r) => r.operator && ![pending, none].includes(r.operator) && !rule(r)) ||
    !selected.length ||
    covered !== selected.length ||
    conflict ||
    selected.some((r) => !r.group.trim()) ||
    (!!d.potability && (!d.stage || !d.context.trim())) ||
    !d.name.trim() ||
    !d.purpose.trim() ||
    (!!model && !d.context.trim()) ||
    source.length > 160 ||
    items.length > 24 ||
    !items.some((i) => i.required)
  function close() {
    if (!busy) set(undefined)
  }
  function persist() {
    if (
      saved &&
      JSON.parse(saved).name !== d.name &&
      !window.confirm('Substituir o rascunho local salvo para esta matriz?')
    )
      return false
    const value = JSON.stringify(d)
    localStorage.setItem(storage, value)
    save(value)
    close()
    return true
  }
  const [query, search] = useState('')
  const [lists, filter] = useState(false)
  const [only, show] = useState(false)
  const [open, toggle] = useState('')
  const step = d.step === 1 ? 1 : d.step >= 5 ? 3 : 2
  const labels = ['Escolher modelo', 'Ajustar ficha', 'Conferir e publicar']
  const matches = (v: string) => v.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  const issues = (r: Row) =>
    !method(r) ? 'Vincular método' : criterion(r) === pending ? 'Conferir referência' : ''
  const pendingCount = selected.filter(issues).length
  function context(changes: Partial<Draft>) {
    patch({
      ...changes,
      rows: d.rows.map((r) => ({ ...r, ...reset, source: '', condition: '', edition: '', expression: '' })),
    })
  }
  function move(i: number, by: number) {
    const rows = d.rows.slice()
    rows.splice(i + by, 0, ...rows.splice(i, 1))
    patch({ rows })
  }
  async function publish() {
    if (blocked || pendingCount) return
    if (
      await send({
        action: 'publish-package',
        previousId: d.previousId,
        definition: {
          validFrom: d.validFrom,
          validUntil: d.validUntil,
          name: d.name,
          model: d.model || undefined,
          context: d.context.trim() || undefined,
          potability: d.potability,
          matrix,
          origin: d.stage || d.origin,
          purpose: d.purpose,
          source,
          items,
        },
      })
    ) {
      if (saved && JSON.parse(saved).name === d.name) {
        localStorage.removeItem(storage)
        save(null)
      }
      close()
    }
  }
  return (
    <>
      <div className="setup-banner">
        <h3>Minhas fichas</h3>
        <div className="setup-tools">
          {saved && (
            <>
              Rascunho neste navegador · {JSON.parse(saved).name || 'Nova ficha'}
              <button className="button" onClick={resume}>
                Continuar
              </button>
            </>
          )}
          <button
            className="button primary"
            onClick={() => {
              show(false)
              toggle('')
              set(blank)
            }}
          >
            Nova ficha
          </button>
        </div>
      </div>
      {draft && (
        <Modal title={step + ' de 3 · ' + labels[step - 1]} onClose={close}>
          <div className="service-package guided-package">
            {step === 1 ? (
              <>
                <div className="setup-tools">
                  <input
                    type="search"
                    placeholder="Pesquisar modelos"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  {['Por serviço', 'Listas de parâmetros'].map((v, i) => (
                    <button
                      className={lists === !!i ? 'button primary' : 'button'}
                      key={v}
                      onClick={() => filter(!!i)}
                    >
                      {v}
                    </button>
                  ))}
                  <button className="button" onClick={() => choose()}>
                    Começar do zero
                  </button>
                </div>
                {(lists
                  ? panels.map((t) => ({
                      name: t.definition.name,
                      count: t.definition.parameters!.length,
                      use: () => loadPanel(t),
                    }))
                  : models.map((p) => ({ name: p.name, count: p.rows.length, use: () => choose(p) }))
                )
                  .filter((o) => matches(o.name))
                  .map((o) => (
                    <div className="setup-banner" key={o.name}>
                      <span>
                        {o.name} · {o.count} parâmetros
                      </span>
                      <button className="button" onClick={o.use}>
                        Usar modelo
                      </button>
                    </div>
                  ))}
              </>
            ) : (
              <>
                {step === 2 ? (
                  <>
                    <div className="sheet-fields">
                      {d.previousId && (
                        <>
                          <label>
                            Vigente desde
                            <input
                              type="date"
                              value={d.validFrom || ''}
                              onChange={(e) => patch({ validFrom: e.target.value || undefined })}
                            />
                          </label>
                          <label>
                            Até
                            <input
                              type="date"
                              value={d.validUntil || ''}
                              onChange={(e) => patch({ validUntil: e.target.value || undefined })}
                            />
                          </label>
                        </>
                      )}
                      <label>
                        Nome da ficha
                        <input
                          maxLength={120}
                          value={d.name}
                          onChange={(e) => patch({ name: e.target.value })}
                        />
                      </label>
                      <label>
                        Finalidade
                        <input
                          maxLength={120}
                          value={d.purpose}
                          onChange={(e) => patch({ purpose: e.target.value })}
                        />
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={!!d.potability}
                          onChange={(e) => context({ potability: e.target.checked, stage: '' })}
                        />{' '}
                        Avaliação de potabilidade
                      </label>
                    </div>
                    <fieldset>
                      <legend>Referência geral</legend>
                      <div className="sheet-fields">
                        <label>
                          Fonte
                          <input
                            maxLength={160}
                            value={d.source}
                            onChange={(e) => context({ source: e.target.value })}
                          />
                        </label>
                        {d.potability && (
                          <label>
                            Etapa
                            <select
                              value={d.stage || ''}
                              onChange={(e) => context({ stage: e.target.value })}
                            >
                              <option value="">Conferir etapa</option>
                              <option>Distribuição SAA/SAC</option>
                              <option>Saída do tratamento</option>
                              <option>Outro contexto</option>
                            </select>
                          </label>
                        )}
                        <label>
                          {d.potability
                            ? 'Plano de amostragem e população atendida'
                            : model?.context || 'Contexto aplicável'}
                          <input
                            maxLength={120}
                            value={d.context}
                            onChange={(e) => context({ context: e.target.value })}
                          />
                        </label>
                      </div>
                      <small>
                        Alterar fonte ou contexto exige reconferir os critérios. Os locais de coleta vêm da
                        OS. Para piscinas, consulte o texto autorizado da ABNT NBR 10818:2026.
                      </small>
                    </fieldset>
                    <div className="setup-tools">
                      <label>
                        <input type="checkbox" checked={only} onChange={(e) => show(e.target.checked)} /> Só
                        pendências
                      </label>
                      <select aria-label="Adicionar parâmetro" value="" onChange={(e) => add(e.target.value)}>
                        <option value="">Adicionar parâmetro</option>
                        {fields
                          .filter(
                            (f, i) =>
                              fields.findIndex((v) => v.key === f.key) === i &&
                              !d.rows.some((r) => r.key === f.key),
                          )
                          .map((f) => (
                            <option key={f.key} value={f.key}>
                              {f.label}
                            </option>
                          ))}
                      </select>
                      <details>
                        <summary>Ações em lote</summary>
                        {['Selecionar todos', 'Limpar seleção'].map((label, i) => (
                          <button
                            key={label}
                            className="button"
                            onClick={() => patch({ rows: d.rows.map((r) => ({ ...r, excluded: !!i })) })}
                          >
                            {label}
                          </button>
                        ))}
                        <button
                          className="button"
                          onClick={() =>
                            patch({
                              rows: d.rows.map((r) =>
                                available(r).length === 1 && !method(r)
                                  ? { ...r, method: available(r)[0].id }
                                  : r,
                              ),
                            })
                          }
                        >
                          Vincular versões únicas aprovadas
                        </button>
                        {panels.map((t) => {
                          const entries = selected
                            .filter((r) => !method(r) && !available(r).length)
                            .map(target)
                            .filter(
                              (f): f is BenchField =>
                                !!f && !!t.definition.parameters?.some((v) => compatibleProcedure(f, v)),
                            )
                          if (entries.length < 2) return null
                          return (
                            <button
                              className="button"
                              key={t.definition.name}
                              onClick={() => {
                                if (persist()) batch(t.definition, entries)
                              }}
                            >
                              Configurar {entries.length} parâmetros juntos · {t.definition.name}
                            </button>
                          )
                        })}
                      </details>
                    </div>
                  </>
                ) : (
                  <>
                    <h3>
                      {d.name} · {d.purpose}
                    </h3>
                    <p>{[d.stage, d.context, d.source].filter(Boolean).join(' · ')}</p>
                  </>
                )}
                <p>
                  {selected.length} parâmetros · {covered} métodos vinculados · {pendingCount} pendências
                  {selected.some((r) => !r.group.trim()) && ' · Informar grupo'}
                  {d.potability && !d.stage && ' · Informar etapa'}
                  {(model || d.potability) && !d.context.trim() && ' · Informar contexto'}
                  {!d.name.trim() && ' · Informar nome'}
                  {!d.purpose.trim() && ' · Informar finalidade'}
                  {conflict && ' · Use uma versão por família'}
                  {!items.some((i) => i.required) && ' · Vincule um parâmetro obrigatório'}
                  {items.length > 24 && ' · Máximo de 24 métodos'}
                </p>
                <div style={{ overflowX: 'auto' }}>
                  <table className="sheet-lines">
                    <thead>
                      <tr>
                        {[
                          'Parâmetro',
                          'Unidade',
                          'Método analítico',
                          'Critério de comparação',
                          'Situação',
                        ].map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {d.rows.map((r, i) => {
                        if (step === 3 ? r.excluded : only && (r.excluded || (!issues(r) && open !== r.key)))
                          return null
                        const f = field(r),
                          m = method(r)
                        const state = r.excluded
                          ? 'Excluído'
                          : issues(r) || (r.operator === none ? 'Sem critério aplicável' : 'Confirmado')
                        const suggest =
                          d.potability &&
                          d.stage === 'Distribuição SAA/SAC' &&
                          /888\/2021/.test(source) &&
                          d.context.trim() &&
                          f?.volume === '100 mL' &&
                          f.expression === 'PRESENCE' &&
                          ['ecoli', 'totalColiforms'].includes(r.key)
                        return (
                          <Fragment key={r.key}>
                            <tr>
                              <td>
                                {step === 2 && (
                                  <input
                                    type="checkbox"
                                    aria-label={'Incluir ' + r.key}
                                    checked={!r.excluded}
                                    onChange={() => change(r, { excluded: !r.excluded })}
                                  />
                                )}{' '}
                                {f?.label || (r.key === 'chlorine' ? 'Escolher fração de cloro' : r.key)}
                                <br />
                                <small>{r.group}</small>
                              </td>
                              <td>{f && form(f)}</td>
                              <td>{m ? analyticalLabel(m, r.key) + ' · ' + describe(m) : '—'}</td>
                              <td>
                                {criterion(r) === pending
                                  ? 'A confirmar'
                                  : criterion(r) === none
                                    ? 'Sem critério aplicável'
                                    : criterion(r)}
                                {step === 3 && rule(r) && (
                                  <small>
                                    {' '}
                                    ·{' '}
                                    {[rule(r)?.basis.source, r.edition, r.condition, r.expression].join(
                                      ' · ',
                                    )}
                                  </small>
                                )}
                              </td>
                              <td>
                                {step === 2 ? (
                                  <button
                                    className="button"
                                    aria-expanded={open === r.key}
                                    onClick={() => toggle(open === r.key ? '' : r.key)}
                                  >
                                    {state}
                                  </button>
                                ) : (
                                  state
                                )}
                              </td>
                            </tr>
                            {step === 2 && open === r.key && (
                              <tr>
                                <td colSpan={5}>
                                  <div className="setup-tools">
                                    <button disabled={!i} onClick={() => move(i, -1)}>
                                      Subir
                                    </button>
                                    <button disabled={i === d.rows.length - 1} onClick={() => move(i, 1)}>
                                      Descer
                                    </button>
                                    <label>
                                      Grupo
                                      <input
                                        maxLength={120}
                                        value={r.group}
                                        onChange={(e) => change(r, { group: e.target.value })}
                                      />
                                    </label>
                                    <label>
                                      <input
                                        type="checkbox"
                                        checked={!!r.optional}
                                        onChange={() => change(r, { optional: !r.optional })}
                                      />{' '}
                                      Opcional
                                    </label>
                                    {r.key === 'chlorine' ? (
                                      <select
                                        value=""
                                        onChange={(e) => {
                                          change(r, { key: e.target.value })
                                          toggle(e.target.value)
                                        }}
                                      >
                                        <option value="">Fração</option>
                                        {['freeChlorine', 'totalChlorine']
                                          .filter((k) => !d.rows.some((v) => v.key === k))
                                          .map((k) => (
                                            <option key={k} value={k}>
                                              {k === 'freeChlorine' ? 'Livre' : 'Total'}
                                            </option>
                                          ))}
                                      </select>
                                    ) : (
                                      <select
                                        aria-label="Formato"
                                        value={r.format || ''}
                                        onChange={(e) => {
                                          const next = {
                                            ...r,
                                            ...reset,
                                            format: e.target.value,
                                            expression: '',
                                          }
                                          const list = available(next)
                                          change(r, {
                                            ...next,
                                            method: list.length === 1 ? list[0].id : undefined,
                                          })
                                        }}
                                      >
                                        {formats(r.key).map((v) => (
                                          <option key={signature(v)} value={signature(v)}>
                                            {form(v)}
                                          </option>
                                        ))}
                                      </select>
                                    )}
                                  </div>
                                  {f && (
                                    <ProcedurePicker
                                      field={f}
                                      approved={available(r)}
                                      selected={m}
                                      others={options(r)}
                                      pick={(id) => change(r, { method: id, ...reset })}
                                      configure={(code, existing) => {
                                        if (persist()) configure(f, code, existing)
                                      }}
                                    />
                                  )}
                                  {suggest && (
                                    <button
                                      className="button"
                                      onClick={() =>
                                        change(r, {
                                          ...reset,
                                          operator: r.key === 'ecoli' ? 'Ausência exigida' : 'Condicionado',
                                          criterion: 'Anexo 1 · padrão bacteriológico',
                                          edition: '888/2021 e alterações aplicáveis',
                                          source: d.source,
                                          expression: '100 mL',
                                          condition:
                                            d.stage +
                                            ' · ' +
                                            d.context +
                                            (r.key === 'ecoli'
                                              ? ''
                                              : ' · avaliar série mensal conforme população e plano'),
                                        })
                                      }
                                    >
                                      Confirmar Anexo 1 ·{' '}
                                      {r.key === 'ecoli'
                                        ? 'Ausência em 100 mL'
                                        : 'Avaliar série mensal por população e plano'}
                                    </button>
                                  )}
                                  <div className="sheet-fields">
                                    <label>
                                      Comparação
                                      <select
                                        value={r.operator || pending}
                                        onChange={(e) => change(r, { ...reset, operator: e.target.value })}
                                      >
                                        {[
                                          pending,
                                          none,
                                          'Máximo',
                                          'Mínimo',
                                          'Faixa',
                                          'Ausência exigida',
                                          'Condicionado',
                                        ].map((v) => (
                                          <option key={v} value={v}>
                                            {v === pending
                                              ? 'A confirmar'
                                              : v === none
                                                ? 'Sem critério aplicável'
                                                : v}
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                    {r.operator && ![pending, none].includes(r.operator) && (
                                      <>
                                        {(
                                          [
                                            'lower',
                                            'upper',
                                            'source',
                                            'edition',
                                            'criterion',
                                            'condition',
                                            'expression',
                                          ] as const
                                        ).map((key, j) => {
                                          if (
                                            (key === 'lower' && !['Faixa', 'Mínimo'].includes(r.operator!)) ||
                                            (key === 'upper' && !['Faixa', 'Máximo'].includes(r.operator!))
                                          )
                                            return null
                                          return (
                                            <label key={key}>
                                              {
                                                [
                                                  'Mínimo',
                                                  'Máximo',
                                                  'Fonte específica',
                                                  'Edição ou redação',
                                                  'Artigo ou tabela',
                                                  'Condição de aplicação',
                                                  'Base de expressão',
                                                ][j]
                                              }
                                              <input
                                                maxLength={[23, 23, 160, 120, 60, 500, 100][j]}
                                                placeholder={key === 'source' ? source : ''}
                                                value={r[key] || ''}
                                                onChange={(e) => change(r, { [key]: e.target.value })}
                                              />
                                            </label>
                                          )
                                        })}
                                        {!rule(r) && (
                                          <p>
                                            Informe a fonte geral, o contexto e os detalhes da regra. Confira
                                            a faixa e os valores.
                                          </p>
                                        )}
                                      </>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="setup-tools">
                  <button
                    className="button"
                    onClick={() => (step === 2 && d.previousId ? close() : patch({ step: step - 1 }))}
                  >
                    Voltar
                  </button>
                  {step === 2 ? (
                    <button className="button primary" onClick={() => patch({ step: 5 })}>
                      Conferir e publicar
                    </button>
                  ) : (
                    <button
                      className="button primary"
                      disabled={blocked || !!pendingCount || busy}
                      onClick={publish}
                    >
                      Publicar ficha
                    </button>
                  )}
                </div>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="button" disabled={busy} onClick={persist}>
              Salvar rascunho neste navegador
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
