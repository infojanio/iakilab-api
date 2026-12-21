import { ParameterSelection } from './ParameterSelection'
import { groupOf } from '../services/analysis-setup'
import { ProcedurePicker } from './ProcedurePicker'
import { analyticalLabel, compatibleProcedure, form } from '../services/analytical'
import type { BenchField } from '../services/bench'
import { useEffect, useState } from 'react'
import { pilots } from '../services/pilots'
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
  packages,
  configure,
  batch,
  initialTemplate,
  initialPilot,
}: {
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
      step: loaded.schema===2 ? loaded.step : loaded.step===1 ? 1 : loaded.step+1,
      rows: loaded.rows.map((r) => {
        const list = available(r)
        return !r.method && list.length === 1 ? { ...r, method: list[0].id } : r
      }),
    })
  }
  const selected = d.rows.filter((r) => !r.excluded)
  const covered = selected.filter(method).length
  const model = pilots.find((p) => p.name === d.model)
  const match = (p: (typeof pilots)[number]) => {
    const text = (d.origin + ' ' + d.purpose).toLowerCase()
    const hit = p.match.exec(text)
    return hit ? text.slice(hit.index).split(/[,.;]/)[0].trim() : undefined
  }
  const models = pilots
    .filter((p) => p.matrix === matrix)
    .sort((a, b) => Number(!!match(b)) - Number(!!match(a)))
  function choose(p?: (typeof pilots)[number]) {
    const rows = p?.rows ?? []
    patch({
      step: 2,
      name: p?.name || d.name,
      model: p?.name ?? '',
      source: p?.source ?? '',
      context: '',
      rows: rows.map((r) => {
        const list = available(r)
        return { ...r, method: list.length === 1 ? list[0].id : undefined }
      }),
    })
  }
  const panels=templates.filter(t=>t.definition.reportPanel && t.definition.parameters?.length)
  function loadPanel(template:BenchView['templates'][number]){
    const params=template.definition.parameters!
    patch({step:2, model:'', context:'', source:'',name:d.name||template.definition.name,
      rows:params.map(f=>{
        const row={key:f.key,group:groupOf(f),format:signature(f)}
        const list=available(row)
        return {...row,method:list.length===1?list[0].id:undefined}
      })})
  }
  useEffect(()=>{
    if(initialPilot)choose(initialPilot)
    else if(initialTemplate)loadPanel(initialTemplate)
  },[initialPilot,initialTemplate])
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
    return { operator, lower, upper, item: r.criterion.trim() }
  }
  function criterion(r: Row) {
    const c = rule(r)
    return c
      ? [c.operator, c.lower, c.upper, c.item].filter(Boolean).join(' ')
      : r.operator === none
        ? none
        : pending
  }
  const profiles = packages.filter(
    (p) =>
      (p.definition.model || '') === d.model &&
      p.definition.context &&
      p.definition.source &&
      p.definition.items.some((i) => i.parameters.some((f) => f.criterion)),
  )
  function applyProfile(id: string) {
    const profile = profiles.find((p) => p.id === id)?.definition
    if (!profile) return
    const context = profile.context ?? ''
    patch({
      source: profile.source.replace(' · ' + context, ''),
      context,
      rows: d.rows.map((r) => {
        const f = field(r)
        const c = profile.items
          .flatMap((i) => i.parameters)
          .find(
            (p) => p.key === r.key && p.unit === f?.unit && p.expression === (f?.expression ?? ''),
          )?.criterion
        return { ...r, operator: c?.operator, criterion: c?.item, lower: c?.lower, upper: c?.upper }
      }),
    })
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
      required: !r.optional,
      reportGroup: r.group,
      reference: criterion(r),
      criterion: rule(r),
    })
    item.required = item.parameters.some((p) => p.required)
  }
  const conflict = new Set(items.map((i) => i.familyId)).size !== items.length
  const source = [d.source.trim(), d.context.trim()].filter(Boolean).join(' · ')
  const blocked =
    selected.some((r) => r.operator && ![pending, none].includes(r.operator) && !rule(r)) ||
    !selected.length ||
    covered !== selected.length ||
    conflict ||
    !d.name.trim() ||
    !d.purpose.trim() ||
    !d.origin.trim() ||
    source.length > 160 ||
    items.length > 24 ||
    !items.some((i) => i.required)
  function close() {
    if (!busy) set(undefined)
  }
  function persist() {
    const value = JSON.stringify(d)
    localStorage.setItem(storage, value)
    save(value)
    close()
  }
  const steps=['Modelo de ficha','Configuração','Revisão']
  const step=d.step===5?3:d.step===1?1:2
  const pendingCount=selected.filter(r=>criterion(r)===pending).length
  const rowFields=d.rows.map(r=>field(r)??{key:r.key,label:r.key==='chlorine'?'Cloro residual · confirmar fração':r.key,unit:'',required:true})
  const missingDetails=!d.name.trim()||!d.origin.trim()||!d.purpose.trim()
  function advance(step:number){
    patch({step})
    document.querySelector('.modal:has(.guided-package)')?.scrollTo(0,0)
  }
  return (
    <>
      <div className="setup-banner">
        <div><h3>Minhas fichas</h3><p>Consulte as fichas do laboratório ou crie uma a partir de um modelo.</p></div>
        <div className="setup-tools">
          <button className="button primary" onClick={()=>set(blank)}>Nova ficha</button>
          {saved&&<button className="button" onClick={resume}>Continuar rascunho local</button>}
        </div>
      </div>
      {draft && (
        <Modal title={step+' de 3 · '+steps[step-1]} onClose={close}>
          <div className="service-package guided-package">
            <ol className="setup-steps">{steps.map((label,index)=><li key={label} aria-current={index+1===step?'step':undefined}>{index+1} · {label}</li>)}</ol>
            <div className="guided-summary">
              <strong>
                {matrix === 'SOIL' ? 'Solo' : 'Água e efluentes'} · {d.name} · {d.origin} · {d.purpose}
              </strong>
              <p>
                {selected.length} parâmetros selecionados · {covered} com método aprovado ·{' '}
                {selected.filter((r) => criterion(r) === pending).length} critérios pendentes
              </p>
            </div>
            {d.step===1&&<div className="form-grid">
              {(['origin', 'purpose', 'name'] as const).map((k) => (
                <label className="field" key={k}>
                  {{ origin: 'Origem ou ponto', purpose: 'Finalidade', name: 'Nome da ficha' }[k]}
                  <input maxLength={120} value={d[k]} onChange={(e) => patch({ [k]: e.target.value })} />
                </label>
              ))}
            </div>}
            {d.step === 1 ? (<>
              <h3>Relatório com lista completa</h3>
              <p>Carregue todos os parâmetros da ficha. Na próxima etapa, mantenha a lista ou ajuste apenas este serviço.</p>
              {panels.map(t=><article className="bench-method-card" key={t.definition.name}>
                <div><strong>{t.definition.name}</strong><p>{t.definition.parameters!.length} parâmetros · Modelo completo</p></div>
                <button className="button" onClick={()=>loadPanel(t)}>Carregar lista completa</button>
              </article>)}
              <h3>Serviços sugeridos</h3>
              {models.map((p) => (
                <article key={p.name} className="bench-method-card">
                  <div>
                    <strong>{p.name}</strong>
                    <p>
                      {match(p)
                        ? 'Sugestão pela indicação de “' + match(p) + '” na origem ou finalidade.'
                        : p.source}{' '}
                      {p.rows.length} parâmetros · {p.context}
                    </p>
                  </div>
                  <button
                    className="button"
                    onClick={() => (d.model === p.name ? advance(2) : choose(p))}
                  >
                    {d.model === p.name ? 'Continuar' : 'Escolher serviço'}
                  </button>
                </article>
              ))}
              <button className="button" onClick={()=>choose()}>Montar do zero</button>
              {d.rows.length>0&&<button className="button primary" onClick={()=>advance(2)}>Manter minha seleção</button>}
            </>) : (
              <>
                {step===2&&missingDetails&&<p role="alert">Preencha a origem, a finalidade e o nome da ficha.</p>}
                {step===2&&<div className="form-grid">{(['origin','purpose','name'] as const).map(k=>
                  <label key={k} className="field">{{origin:'Origem ou ponto',purpose:'Finalidade',name:'Nome da ficha'}[k]}
                  <input maxLength={120} value={d[k]} onChange={e=>patch({[k]:e.target.value})}/></label>)}</div>}
                {step===2&&<>
                  <p>Escolha o que compõe o serviço. Desmarcar um parâmetro só altera este rascunho. Para incluí-lo no relatório, mantenha-o selecionado.</p>
                  {!!d.rows.length&&<ParameterSelection fields={rowFields} groups={new Map(d.rows.map(r=>[r.key,r.group]))}
                    selected={new Set(selected.map(r=>r.key))}
                    change={keys=>patch({rows:d.rows.map(r=>({...r,excluded:!keys.has(r.key)}))})}/>}
                </>}
                {step===2&&<>
                  <p>Confira as versões sugeridas. Uma única versão aprovada compatível é vinculada automaticamente. Abra a busca da linha para escolher outra técnica ou retomar uma ficha.</p>
                  {panels.map(t=>{
                    const entries=selected.filter(r=>!method(r)&&!available(r).length).map(target)
                      .filter((f):f is BenchField=>!!f&&!!t.definition.parameters?.some(v=>compatibleProcedure(f,v)))
                    if(entries.length<2)return null
                    return <button className="button" key={t.definition.name} onClick={()=>{persist();batch(t.definition,entries)}}>
                      Configurar {entries.length} parâmetros juntos · {t.definition.name}
                    </button>
                  })}
                </>}
                {d.step===5&&<>
                  <h3>Composição do relatório</h3>
                  <p>{d.source||'Fonte não informada'} · {d.context||'Contexto não informado'}</p>
                  <p>Confira os parâmetros e critérios antes de publicar a ficha.</p>
                  {source&&<p><strong>Fonte dos critérios</strong> {source}</p>}
                  <div className="setup-table"><table><thead><tr><th>Parâmetro</th><th>Unidade</th><th>Método e versão</th><th>Critério</th><th>Exigência</th></tr></thead>
                  <tbody>{selected.map(r=>{
                    const f=field(r),m=method(r)
                    return <tr key={r.key}><td>{f?.label||r.key}</td><td>{f?.unit||'—'}</td><td>{m?analyticalLabel(m,r.key):'Pendente'}</td><td>{criterion(r)}</td><td>{r.optional?'Opcional':'Obrigatório'}</td></tr>
                  })}</tbody></table></div>
                  {!!pendingCount&&<p role="status">{pendingCount} critérios ainda pendentes. Volte para conferir as regras ou indicar explicitamente quando a comparação não se aplica.</p>}
                </>}
                {step === 2 && (
                  <>
                    <p>
                      O método descreve a técnica. A referência define como comparar o resultado para este serviço. Fonte citada · {model?.source || 'Serviço próprio'}. Confira a redação, a unidade e
                      o item antes de confirmar. Condições e séries exigem revisão técnica.
                    </p>
                    {model && model !== pilots[6] && (
                      <button
                        className="button small"
                        onClick={() =>
                          patch({ source: model.source, rows: d.rows.map((r) => ({ ...r, ...reset })) })
                        }
                      >
                        Usar fonte citada e revisar critérios
                      </button>
                    )}
                    <div className="form-grid">
                      {!!profiles.length && (
                        <label className="field">
                          Copiar critérios compatíveis e revisar o contexto
                          <select value="" onChange={(e) => applyProfile(e.target.value)}>
                            <option value="">Escolha um perfil local</option>
                            {profiles.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.definition.name} · v{p.version} · {p.definition.source}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <label className="field">
                        Fonte e edição conferidas
                        <input
                          maxLength={100}
                          value={d.source}
                          onChange={(e) => patch({ source: e.target.value })}
                        />
                      </label>
                      <label className="field">
                        {model?.context || 'Contexto de aplicação'}
                        <input
                          maxLength={57}
                          value={d.context}
                          onChange={(e) => patch({ context: e.target.value })}
                        />
                      </label>
                    </div>
                    {!d.context.trim() && (
                      <p>Falta informar {model?.context || 'o contexto'} para confirmar critérios.</p>
                    )}
                  </>
                )}
                {step===2&&[...new Set(d.rows.map((r) => r.group))].map((group) => {
                  const rows = d.rows.filter((r) => r.group === group && !r.excluded)
                  if (!rows.length) return null
                  return (
                    <fieldset key={group}>
                      <legend>{group}</legend>
                      {step === 2 && (
                        <>
                          <label className="field">Método para parâmetros compatíveis</label>
                          <select
                            aria-label={'Vincular grupo ' + group}
                            value=""
                            onChange={(e) =>
                              patch({
                                rows: d.rows.map((r) =>
                                  r.group === group && available(r).some((m) => m.id === e.target.value)
                                    ? {
                                        ...r,
                                        method: e.target.value,
                                        operator: undefined,
                                        criterion: undefined,
                                        lower: undefined,
                                        upper: undefined,
                                      }
                                    : r,
                                ),
                              })
                            }
                          >
                            <option value="">Aplicar aos compatíveis</option>
                            {methods
                              .filter((m) => rows.some((r) => available(r).includes(m)))
                              .map((m) => (
                                <option key={m.id} value={m.id}>
                                  {describe(m)}
                                </option>
                              ))}
                          </select>
                        </>
                      )}
                      {rows.map((r, i) => {
                        const m = method(r),
                          f = field(r),
                          list = options(r)
                        return (
                          <div className="guided-row" key={r.key}>
                            <header className="guided-row-header">
                              <div>
                                <h4>{f?.label ?? (r.key === 'chlorine' ? 'Cloro residual' : r.key)}</h4>
                                {f && <small>{form(f)}</small>}
                              </div>
                              {r.key !== 'chlorine' && <div className="guided-row-actions">
                                <label>
                                  <input
                                    type="checkbox"
                                    checked={!r.optional}
                                    onChange={() => change(r, { optional: !r.optional })}
                                  />{' '}
                                  Obrigatório
                                </label>
                                <button
                                  className="button small"
                                  disabled={!i}
                                  onClick={() => {
                                    const next = [...d.rows],
                                      j = next.indexOf(r),
                                      k = next.indexOf(rows[i - 1])
                                    next[j] = next[k]
                                    next[k] = r
                                    patch({ rows: next })
                                  }}
                                >
                                  Mover acima
                                </button>
                              </div>}
                            </header>
                            {r.key === 'chlorine' ? (
                              <select
                                aria-label="Fração de cloro"
                                value=""
                                onChange={(e) => {
                                  const key = e.target.value
                                  const list = available({ ...r, key })
                                  change(r, {
                                    key,
                                    ...reset,
                                    method: list.length === 1 ? list[0].id : undefined,
                                  })
                                }}
                              >
                                <option disabled value="">
                                  Confirmar fração
                                </option>
                                <option value="freeChlorine">Livre</option>
                                <option value="totalChlorine">Total</option>
                              </select>
                            ) : (
                              <>
                              <section className="guided-method" aria-label="Método analítico">
                                <h4>Método analítico</h4>
                                {formats(r.key).length > 1 && (
                                  <select
                                    aria-label={'Forma de resultado ' + r.key}
                                    value={r.format ?? ''}
                                    onChange={(e) =>
                                      change(r, { ...reset, format: e.target.value, method: undefined })
                                    }
                                  >
                                    {formats(r.key).map((v, i) => (
                                      <option key={signature(v)} value={i ? signature(v) : ''}>
                                        {form(v)}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                {f ? (
                                  <ProcedurePicker
                                    field={f}
                                    approved={available(r)}
                                    selected={m}
                                    others={list}
                                    pick={(id) => change(r, { ...reset, method: id })}
                                    configure={(code, existing) => {
                                      persist()
                                      configure(f, code, existing)
                                    }}
                                  />
                                ) : (
                                  <span>Forma indisponível · selecione novamente</span>
                                )}
                              </section>
                              <section className="guided-criterion" aria-label="Critério de comparação">
                                <h4>Critério de comparação</h4>
                                <select
                                  aria-label={'Critério ' + r.key}
                                  value={r.operator ?? pending}
                                  onChange={(e) =>
                                    change(r, {
                                      operator: e.target.value,
                                      criterion: '',
                                      lower: '',
                                      upper: '',
                                    })
                                  }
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
                                    <option key={v}>{v}</option>
                                  ))}
                                </select>
                                {['Faixa', 'Mínimo'].includes(r.operator ?? '') && (
                                  <input
                                    aria-label={'Mínimo ' + r.key}
                                    placeholder="Mínimo inclusivo"
                                    value={r.lower ?? ''}
                                    onChange={(e) => change(r, { lower: e.target.value })}
                                  />
                                )}
                                {['Faixa', 'Máximo'].includes(r.operator ?? '') && (
                                  <input
                                    aria-label={'Máximo ' + r.key}
                                    placeholder="Máximo inclusivo"
                                    value={r.upper ?? ''}
                                    onChange={(e) => change(r, { upper: e.target.value })}
                                  />
                                )}
                                {r.operator && ![pending, none].includes(r.operator) && (
                                  <input
                                    aria-label={'Valor e fonte ' + r.key}
                                    placeholder="Base, item e condição"
                                    maxLength={60}
                                    value={r.criterion ?? ''}
                                    onChange={(e) => change(r, { criterion: e.target.value })}
                                  />
                                )}
                                <small>{criterion(r)}</small>
                              </section>
                              </>
                            )}
                          </div>
                        )
                      })}
                    </fieldset>
                  )
                })}
                {step === 2 && (
                  <label className="field">
                    Incluir parâmetro
                    <select value="" onChange={(e) => add(e.target.value)}>
                      <option value="">Selecione</option>
                      {[
                        ...new Map(
                          [...fields, ...methods.flatMap(outputs)].map((f) => [f.key, f]),
                        ).values(),
                      ]
                        .filter(
                          (f) =>
                            !d.rows.some((r) => r.key === f.key) &&
                            !(model === pilots[1] && ['freeChlorine', 'totalChlorine'].includes(f.key)),
                        )
                        .map((f) => (
                          <option key={f.key} value={f.key}>
                            {f.label} · {f.unit}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                {items.length > 24 && (
                  <p role="alert">
                    O pacote aceita até 24 fichas. Agrupe procedimentos em versões multiparâmetro.
                  </p>
                )}
                {conflict && <p>Escolha uma única versão de cada família.</p>}
                {step===2 && covered !== selected.length && (
                  <p>
                    Pendentes ·{' '}
                    {selected
                      .filter((r) => !method(r))
                      .map((r) => field(r)?.label ?? r.key)
                      .join(', ')}
                    . Abra a busca para configurar ou aprovar uma versão.
                  </p>
                )}
                {step===2&&!items.some((i) => i.required) && <p>Inclua pelo menos um parâmetro obrigatório.</p>}
                {step === 2 && blocked && (
                  <p role="alert">
                    Confira nome, origem, finalidade, métodos e critérios. Informe o item da fonte e os
                    limites em ordem crescente ou deixe o critério pendente.
                  </p>
                )}
                <button className="button" onClick={()=>advance(step===3?2:1)}>Voltar</button>
                {step===2 ? (
                  <button className="button primary" disabled={busy||missingDetails||blocked}
                    onClick={()=>advance(5)}>Revisar ficha</button>
                ) : (
                  <button
                    className="button primary"
                    disabled={busy || blocked}
                    onClick={async () => {
                      if (
                        await send({
                          action: 'publish-package',
                          definition: {
                            name: d.name,
                            model: d.model || undefined,
                            context: d.context.trim() || undefined,
                            matrix,
                            origin: d.origin,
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
                    }}
                  >
                    Publicar ficha para uso na OS
                  </button>
                )}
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
