import {modelProfile} from '../services/analysis-setup'
import { useSheetDraft } from './useSheetDraft'
import {
  comparison,
  bottled,
  sourceUrl,
  serviceSource,
  sources,
  distribution,
  stages,
  guidance,
  permittedMethod,
} from '../services/technical-catalog'
import { suggestions } from '../services/analytical'
import { Fragment } from 'react'
import { groupOf } from '../services/analysis-setup'
import { ProcedurePicker } from './ProcedurePicker'
import { compatibleProcedure, form, searchTerm } from '../services/analytical'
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
import { ArrowRight, CheckCircle2, FileText, Save } from 'lucide-react'

type Row = {
  noCriterionReason?: string
  review?: boolean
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
export type Draft = {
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
  tab,
  go,
  published,
}: {
  revision?: BenchView['packages'][number]
  tab: number
  go: (id: number) => void
  published: (name: string) => void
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
  const [saved] = useState<Draft | false | null>(() => {
    try {
      const raw = localStorage.getItem(storage)
      if (!raw) return null
      const data = JSON.parse(raw) as Draft
      return Array.isArray(data.rows) && typeof data.name === 'string' ? data : false
    } catch {
      return false
    }
  })
  const sync = useSheetDraft(lab, matrix, draft)
  const d = draft ?? blank
  const patch = (changes: Partial<Draft>) => set({ ...d, ...changes })
  const change = (row: Row, changes: Partial<Row>) =>
    patch({ rows: d.rows.map((r) => (r === row ? { ...r, ...changes } : r)) })
  const fields = templates.flatMap((t) => t.serviceFields ?? t.fields)
  const signature = (f: BenchField) => JSON.stringify([f.unit, f.expression, f.volume])
  function formats(key: string) {
    const base = fields.find((f) => f.key === key)
    const extra: BenchField[] =
      key === 'ecoli' && base?.group === 'BACTERIOLOGICAL'
        ? [{ ...base, unit: '250 mL', volume: '250 mL', expression: 'PRESENCE' }]
        : []
    const list = [
      ...fields,
      ...extra,
      ...methods.filter((m) => m.stage !== 'ARCHIVED').flatMap(outputs),
    ].filter(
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
  function options(r: Row, potability = d.potability) {
    const expected = target(r)
    return methods.filter(
      (m) =>
        expected &&
        outputs(m).some(
          (f) =>
            compatibleProcedure(expected, f) &&
            permittedMethod(m.definition.name, f.method || m.definition.reference, !!potability),
        ),
    )
  }
  const available = (r: Row, potability = d.potability) =>
    options(r, potability).filter(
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
  const reset = {
    review: false,
    operator: undefined,
    criterion: undefined,
    lower: undefined,
    upper: undefined,
  }
  function resume() {
    sync.start()
    if (!saved) return
    const loaded = saved
    go(loaded.step === 1 ? 1 : 2)
    show(false)
    toggle('')
    set({
      ...blank,
      ...loaded,
      schema: 2,
      step: loaded.schema === 2 ? loaded.step : loaded.step === 1 ? 1 : loaded.step + 1,
      rows: loaded.rows.map((r) => {
        const list = available(r, loaded.potability)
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
    if (!start()) return
    const rows = p?.rows ?? []
    const profile = {
      model: p?.name || '',
      potability: !!p && /tratada|consumo humano/i.test(p.name),
      stage: p?.name.includes('ponto de distribuição') ? distribution : '',
      source: serviceSource(p?.name || '') || p?.source || '',
      context: '',
    }
    set({
      ...blank,
      step: 2,
      name: p?.name || '',
      purpose: p ? modelProfile(p.name,matrix).purpose : '',
      ...profile,
      rows: rows.map((r) => {
        const list = available(r, profile.potability)
        return { ...r, ...comparison(profile, target(r)), method: list.length === 1 ? list[0].id : undefined }
      }),
    })
  }
  const panels = templates.filter((t) => t.definition.reportPanel && t.definition.parameters?.length)
  function loadPanel(template: BenchView['templates'][number]) {
    if (!start()) return
    const params = template.definition.parameters!
    const source = serviceSource(template.definition.name)

    set({
      ...blank,
      step: 2,
      purpose: '',
      potability: false,
      stage: '',
      model: template.definition.name,
      context: '',
      source,
      name: template.definition.name,
      rows: params.map((f) => {
        const row = { key: f.key, group: groupOf(f), format: signature(f) }
        const list = available(row, false)
        return { ...row, method: list.length === 1 ? list[0].id : undefined }
      }),
    })
  }
  useEffect(() => {
    if (revision) {
      if (sync.dirty) return
      sync.start()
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
              noCriterionReason: param.noCriterionReason,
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
        previousId: revision.id || undefined,
        validFrom: def.validFrom,
        validUntil: def.validUntil,
        rows,
      })
    }
  }, [revision])
  function add(key: string) {
    if (key) {
      const row = { group: 'Adicionais', key }
      const list = available(row)
      patch({
        rows: [
          ...d.rows,
          { ...row, ...comparison(d, target(row)), method: list.length === 1 ? list[0].id : undefined },
        ],
      })
    }
  }
  function rule(r: Row) {
    const operator = r.operator
    if (
      r.review ||
      !operator ||
      [pending, none].includes(operator) ||
      !d.context.trim() ||
      !d.source.trim() ||
      !r.criterion?.trim()
    )
      return
    const lower = ['Mínimo', 'Superior a', 'Faixa'].includes(operator) ? r.lower || '' : undefined
    const upper = ['Máximo', 'Inferior a', 'Faixa'].includes(operator) ? r.upper || '' : undefined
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
      : r.operator === none && r.noCriterionReason?.trim()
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
      noCriterionReason: r.operator === none ? r.noCriterionReason : undefined,
      reference: criterion(r),
      criterion: rule(r),
    })
    item.required = item.parameters.some((p) => p.required)
  }
  const conflict = new Set(items.map((i) => i.familyId)).size !== items.length
  const source = d.source.trim()
  const blocked =
    selected.some((r) => r.operator && ![pending, none].includes(r.operator) && !rule(r)) ||
    (d.source === sources.river && !stages(d.source).includes(d.stage || '')) ||
    !selected.length ||
    covered !== selected.length ||
    conflict ||
    selected.some((r) => !r.group.trim()) ||
    (!!d.potability && (!d.stage || !d.context.trim())) ||
    !d.name.trim() ||
    !d.purpose.trim() ||
    (!!model && !d.context.trim()) ||
    (!!d.validFrom && !!d.validUntil && d.validUntil < d.validFrom) ||
    source.length > 160 ||
    items.length > 24 ||
    !items.some((i) => i.required)
  function close() {
    if (!busy) set(undefined)
  }
  function persist() {
    if (sync.dirty) {
      window.alert('Aguarde a sincronização do rascunho para continuar.')
      return false
    }
    close()
    return true
  }
  const [segment,setSegment]=useState('')
  const [query, search] = useState('')
  const [lists, filter] = useState(false)
  const [only, show] = useState(false)
  const [dragKey,drag]=useState('')
  const [open, toggle] = useState('')
  const step = d.step === 1 ? 1 : d.step >= 5 ? 3 : 2
  function start() {
    if (sync.dirty) {
      window.alert('Aguarde a sincronização da ficha atual.')
      return false
    }
    sync.start()
    show(false)
    toggle('')
    go(2)
    return true
  }
  const issues = (r: Row) =>
    !method(r) ? 'Vincular método' : criterion(r) === pending ? 'Conferir critério' : ''
  const choices = lists
    ? panels.map((t) => ({
        name: t.definition.name,
        source: serviceSource(t.definition.name),
        summary: t.definition.parameters!.map((f) => f.label),
        use: () => loadPanel(t),
      }))
    : models.map((p) => ({
        name: p.name,
        source: serviceSource(p.name) || p.source,
        summary: p.rows.map((r) => fields.find((f) => f.key === r.key)?.label || 'Cloro residual'),
        use: () => choose(p),
      }))
  const matches = (v: string) => searchTerm(v).includes(searchTerm(query.trim()))
  const filtered = choices.filter(o => {
    const profile=modelProfile(o.name,matrix)
    return (lists||!segment||profile.segment===segment)&&matches([o.name,o.source,lists?'':profile.family,...o.summary].join(' '))
  })

  const families = new Map<string, typeof filtered>()
  for(const option of filtered){
    const profile=modelProfile(option.name,matrix)
    const id=lists?option.name:JSON.stringify([profile.family,option.summary,option.source])
    families.set(id,[...(families.get(id)??[]),option])
  }
  const pendingCount = selected.filter(issues).length
  function context(changes: Partial<Draft>) {
    const next = { ...d, ...changes }
    if (Object.entries(changes).every(([k, v]) => v === d[k as keyof Draft])) return
    const affected = d.rows.filter((r) => r.operator && !r.excluded)
    if (
      affected.length &&
      !window.confirm(
        'Revisar critérios de ' +
          affected.map((r) => field(r)?.label || r.key).join(', ') +
          '? Critérios próprios serão mantidos para conferência.',
      )
    )
      return
    patch({
      ...changes,
      rows: d.rows.map((original) => {
        const volume =
          changes.stage === bottled ? '250 mL' : changes.stage === distribution ? '100 mL' : undefined
        const format =
          volume && original.key === 'ecoli'
            ? formats(original.key).find((f) => f.expression === 'PRESENCE' && f.volume === volume)
            : undefined
        const r = format ? { ...original, format: signature(format) } : original
        const list = available(r, next.potability)
        const method = list.find((m) => m.id === r.method)?.id ?? (list.length === 1 ? list[0].id : undefined)
        if (!format && r.operator && ((r.source && r.source !== d.source) || changes.context !== undefined))
          return {
            ...r,
            method,
            review: true,
            condition:
              changes.context !== undefined && r.condition === comparison(d, target(r))?.condition
                ? comparison(next, target(r))?.condition
                : r.condition,
          }
        return {
          ...r,
          method,
          ...reset,
          review: false,
          source: '',
          condition: '',
          edition: '',
          expression: '',
          ...comparison(next, target(r)),
        }
      }),
    })
  }
  function move(i: number, by: number) {
    const rows = d.rows.slice()
    rows.splice(i + by, 0, ...rows.splice(i, 1))
    patch({ rows })
  }
  async function publish() {
    if (sync.dirty || !sync.base || blocked || pendingCount) return
    if (
      await send({
        action: 'publish-package',
        draft: sync.base,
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
      sync.start()
      close()
      published(d.name)
    }
  }
  return (
    <>
      {draft && (
        <div className="resume-sheet" role="status">
          <span>
            {sync.failed ||
              (sync.saving
                ? 'Salvando…'
                : sync.dirty
                  ? 'Alterações pendentes'
                  : 'Salvo no laboratório · revisão ' + sync.base?.revision)}
          </span>
          {sync.storageError && <strong>Cópia local indisponível. Aguarde a sincronização.</strong>}
          {sync.failed && (
            <>
              <button className="button" onClick={sync.retry}>
                Tentar novamente
              </button>
              <button className="button" onClick={() => sync.start()}>
                Salvar como cópia
              </button>
            </>
          )}
        </div>
      )}
      {tab === 5 && (
        <section>
          {!sync.loadError&&!sync.list.length&&!sync.copies.length&&!draft&&!saved&&
            <p>Nenhum rascunho nesta matriz. Comece pelo catálogo de modelos.</p>}
          {sync.loadError && (
            <button className="button" onClick={sync.refresh}>
              Falha ao listar rascunhos · tentar novamente
            </button>
          )}
          {!!(sync.list.length + sync.copies.length) && <h3>Rascunhos do laboratório</h3>}
          {sync.copies.map((copy) => (
            <div className="resume-sheet" key={copy.key}>
              Cópia local · {copy.content.name}
              <button
                className="button"
                disabled={sync.dirty}
                onClick={() => {
                  sync.start()
                  set(copy.content)
                  go(2)
                }}
              >
                Recuperar como nova ficha
              </button>
            </div>
          ))}
          {sync.list.map((row) => (
            <div className="resume-sheet" key={row.id}>
              <span>
                <b>{row.content.name || 'Sem título'}</b> · {row.content.rows.length} parâmetros · rev.{' '}
                {row.revision} · {new Date(row.savedAt).toLocaleString('pt-BR')}
                <small className="cell-sub">
                  {row.content.step === 5 ? 'Conferência' : 'Montagem'} ·{' '}
                  {row.content.source || 'Sem referência'}
                </small>
              </span>
              <button
                className="button"
                disabled={sync.dirty || busy}
                onClick={() => {
                  sync.start(row)
                  set(row.content)
                  go(2)
                }}
              >
                Continuar
              </button>
              <button
                className="button"
                disabled={sync.dirty || busy}
                onClick={() => {
                  sync.start()
                  set({
                    ...row.content,
                    previousId: undefined,
                    name: row.content.name.slice(0, 110) + ' (cópia)',
                  })
                  go(2)
                }}
              >
                Duplicar
              </button>
            </div>
          ))}
        </section>
      )}
      {saved === false && (
        <p role="alert">Não foi possível abrir o rascunho local. Os dados originais foram preservados.</p>
      )}
      {(saved || draft) && tab !== 2 && tab !== 5 && (
        <div className="resume-sheet">
          <FileText size={18} />
          <span>
            {draft ? 'Ficha em andamento' : 'Rascunho neste navegador'} ·{' '}
            <b>{draft?.name || (saved && saved.name) || 'Nova ficha'}</b>
          </span>
          <button className="button" onClick={() => (draft ? go(2) : resume())}>
            Continuar
          </button>
        </div>
      )}
      {tab === 4 && (
        <div className="flow-heading">
          <p>Use as fichas publicadas na OS ou ao criar um laudo.</p>
          <button className="button primary" onClick={() => go(1)}>
            Nova ficha
          </button>
        </div>
      )}
      {tab === 2 && !draft && (
        <div className="sheet-empty">
          <h2>Montar e publicar</h2>
          <p>Escolha um modelo ou continue uma ficha salva para conferir os métodos e critérios.</p>
          <button className="button primary" onClick={() => go(1)}>
            Escolher modelo
          </button>
        </div>
      )}
      {(tab === 1 || (tab === 2 && draft)) && (
        <div className="service-package guided-package">
          {tab === 1 ? (
            <>
              <div className="flow-heading">
                <div>
                  <h2>1 de 3 · Escolher modelo</h2>
                  <p>
                    Selecione o serviço ou uma lista de parâmetros. Você poderá ajustar a composição na
                    próxima etapa.
                  </p>
                </div>
              </div>
              <div className="setup-tools">
                <input
                  type="search"
                  aria-label="Buscar serviço, parâmetro ou fonte" placeholder="Serviço, parâmetro ou fonte"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                {!lists&&<select aria-label="Segmento do catálogo" value={segment} onChange={e=>setSegment(e.target.value)}>
                  <option value="">Todos os segmentos</option><option>Ambiental</option><option>Agrícola</option>
                </select>}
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
              <div className="model-grid">
                {!filtered.length && <p>Nenhum modelo encontrado. Busque pelo serviço ou parâmetro.</p>}
                {Array.from(families.values()).map(([o,...variants]) => (
                  <article key={o.name}>
                    <div>
                      <FileText size={18} /> {o.summary.length} parâmetros
                    </div>
                    {!lists&&<small>{modelProfile(o.name,matrix).segment} · {modelProfile(o.name,matrix).family}</small>}
                    <h3>{o.name}</h3>
                    <small>{o.source || 'Referência a definir'}</small>
                    <details>
                      <summary>Ver todos os parâmetros</summary>
                      {o.summary.join(' · ')}
                    </details>
                    <p>
                      {o.summary.slice(0, 4).join(' · ')}
                      {o.summary.length > 4 ? ' + ' + (o.summary.length - 4) : ''}
                    </p>
                    <button className="button" onClick={o.use}>
                      Usar modelo <ArrowRight size={15} />
                    </button>
                    {variants.length>0&&<details>
                      <summary>Outros modelos com a mesma composição ({variants.length})</summary>
                      {variants.map(v=><button key={v.name} className="button" onClick={v.use}>Usar {v.name}</button>)}
                    </details>}
                  </article>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="flow-heading">
                <div>
                  <h2>{step === 2 ? '2 de 3 · Personalizar ficha' : '3 de 3 · Conferir e publicar'}</h2>
                  <p>
                    {step === 2
                      ? 'Defina o contexto para carregar os critérios e confira o método em cada linha.'
                      : 'Confira os dados que serão usados nas ordens de serviço e nos laudos.'}
                  </p>
                </div>
                <button
                  className="button"
                  disabled={busy || sync.dirty}
                  onClick={() => {
                    if (persist()) go(4)
                  }}
                >
                  <Save size={16} /> Salvar rascunho
                </button>
              </div>
              {step === 2 ? (
                <>
                  <div className="sheet-fields">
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
                        placeholder="Para que será usada esta ficha?" value={d.purpose}
                        onChange={(e) => patch({ purpose: e.target.value })}
                      />
                    </label>
                    {matrix==='WATER'&&<label>
                      <input
                        type="checkbox"
                        checked={!!d.potability}
                        onChange={(e) =>
                          context({
                            potability: e.target.checked,
                            stage: '',
                            source: e.target.checked ? sources.drinking : serviceSource(d.model),
                          })
                        }
                      />{' '}
                      Avaliação de potabilidade
                    </label>}
                  </div>
                  <details className="sheet-validity">
                    <summary>
                      Vigência da ficha · {d.validFrom || 'sem data inicial'} até{' '}
                      {d.validUntil || 'sem data final'}
                    </summary>
                    <div className="sheet-fields">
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
                    </div>
                  </details>
                  {d.validUntil && d.validFrom && d.validUntil < d.validFrom && (
                    <p role="alert">A data final deve ser igual ou posterior à inicial.</p>
                  )}
                  <fieldset>
                    <legend>Critérios do serviço</legend>
                    {!d.stage && (d.potability || stages(d.source).length > 0) && (
                      <p className="flow-callout">
                        Selecione {d.potability ? 'a etapa do abastecimento' : 'a condição normativa'} para
                        carregar as comparações disponíveis.
                      </p>
                    )}
                    <div className="sheet-fields">
                      <label>
                        Fonte
                        <input
                          maxLength={160}
                          key={d.source}
                          defaultValue={d.source}
                          list="sheet-sources"
                          onBlur={(e) => {
                            const value = e.target.value.trim()
                            e.target.value = d.source
                            if (value !== d.source) context({ source: value, stage: '' })
                          }}
                        />
                        <datalist id="sheet-sources">
                          {Object.values(sources).map((v) => (
                            <option key={v} value={v} />
                          ))}
                        </datalist>
                      </label>
                      {!d.potability && !!stages(d.source).length && (
                        <label>
                          Condição normativa
                          <select value={d.stage || ''} onChange={(e) => context({ stage: e.target.value })}>
                            <option value="">Selecionar se aplicável</option>
                            {stages(d.source).map((option) => (
                              <option key={option}>{option}</option>
                            ))}
                          </select>
                        </label>
                      )}
                      {d.potability && (
                        <label>
                          Etapa do abastecimento
                          <select value={d.stage || ''} onChange={(e) => context({ stage: e.target.value })}>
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
                          : d.source === sources.release
                            ? 'Ponto, licença e transição aplicável'
                            : model?.context || 'Contexto aplicável'}
                        <input
                          maxLength={120}
                          key={d.context}
                          defaultValue={d.context}
                          onBlur={(e) => {
                            const value = e.target.value.trim()
                            e.target.value = d.context
                            context({ context: value })
                          }}
                        />
                      </label>
                    </div>
                    <small>
                      Alterar fonte ou contexto exige reconferir os critérios. Os locais de coleta vêm da OS.{' '}
                      {guidance(d.source)}{' '}
                      {sourceUrl(d.source) && (
                        <a href={sourceUrl(d.source)} target="_blank" rel="noopener noreferrer">
                          Consultar referência
                        </a>
                      )}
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
                      <select
                        aria-label="Selecionar por grupo"
                        value=""
                        onChange={(e) => {
                          const group = e.target.value
                          patch({ rows: d.rows.map((r) => ({ ...r, excluded: r.group !== group })) })
                        }}
                      >
                        <option value="" disabled>
                          Selecionar por grupo
                        </option>
                        {[...new Set(d.rows.map((r) => r.group))].filter(Boolean).map((g) => (
                          <option key={g}>{g}</option>
                        ))}
                      </select>
                      <button
                        className="button"
                        onClick={() => patch({ rows: d.rows.map((r) => ({ ...r, excluded: !issues(r) })) })}
                      >
                        Selecionar apenas pendências
                      </button>
                      <button
                        className="button"
                        disabled={!d.rows.some((r) => !r.operator && comparison(d, field(r)))}
                        onClick={() =>
                          patch({
                            rows: d.rows.map((r) => (r.operator ? r : { ...r, ...comparison(d, field(r)) })),
                          })
                        }
                      >
                        Preencher critérios ainda vazios
                      </button>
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
                        disabled={!selected.some((r) => available(r).length === 1 && !method(r))}
                        onClick={() =>
                          window.confirm(
                            'Vincular as versões aprovadas?\n' +
                              selected
                                .filter((r) => available(r).length === 1 && !method(r))
                                .map((r) => (field(r)?.label || r.key) + ' → ' + describe(available(r)[0]))
                                .join('\n'),
                          ) &&
                          patch({
                            rows: d.rows.map((r) =>
                              !r.excluded && available(r).length === 1 && !method(r)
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
                              if (persist())
                                batch(
                                  t.definition,
                                  entries.map((f) => {
                                    const suggestion = suggestions(f.key, f.unit)[0]
                                    return { ...f, method: suggestion?.prefill ? suggestion.code : '' }
                                  }),
                                )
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
                    {d.name}
                    {d.name !== d.purpose && ' · ' + d.purpose}
                  </h3>
                  <p>{[d.stage, d.context, d.source].filter(Boolean).join(' · ')}</p>
                  <details className="setup-history">
                    <summary>Prévia das linhas do laudo</summary>
                    <p>Conferência da composição. Os resultados serão informados na bancada.</p>
                    <div className="table-wrap"><table>
                      <thead><tr><th>Parâmetro</th><th>Resultado</th><th>Unidade</th><th>Procedimento</th><th>Referência</th></tr></thead>
                      <tbody>{selected.map(r=>{
                        const f=field(r), m=method(r)
                        return <tr key={r.key}><th scope="row">{f?.label||r.key}</th>
                          <td>—</td><td>{f?.unit||'—'}</td><td>{m?(f?.method||m.definition.reference):'Pendente'}</td>
                          <td>{criterion(r)}</td></tr>
                      })}</tbody>
                    </table></div>
                  </details>
                </>
              )}
              <div className="sheet-summary">
                <span>{selected.length} parâmetros</span>
                <span>{covered} com método</span>
                <span>{selected.filter((r) => criterion(r) !== pending).length} com critério revisado</span>
                <strong>{pendingCount ? pendingCount + ' a resolver' : 'Linhas conferidas'}</strong>
              </div>
              <p className="flow-issues">
                {!selected.length && 'Selecione pelo menos um parâmetro.'}
                {selected.some((r) => !r.group.trim()) && ' · Informar grupo'}
                {d.potability && !d.stage && ' · Informar etapa'}
                {(model || d.potability) && !d.context.trim() && ' · Informar contexto'}
                {!d.name.trim() && ' · Informar nome'}
                {!d.purpose.trim() && ' · Informar finalidade'}
                {conflict && ' · Use uma versão por família'}
                {!!covered && !items.some((i) => i.required) && ' · Vincule um parâmetro obrigatório'}
                {items.length > 24 && ' · Máximo de 24 métodos'}
              </p>
              <div style={{ overflowX: 'auto' }}>
                <table className="sheet-lines">
                  <thead>
                    <tr>
                      {['Parâmetro', 'Unidade', 'Método analítico', 'Critério de comparação', 'Situação'].map(
                        (h) => (
                          <th key={h}>{h}</th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {d.rows.map((r, i) => {
                      if (step === 3 ? r.excluded : only && (r.excluded || (!issues(r) && open !== r.key)))
                        return null
                      const f = field(r),
                        m = method(r)
                      const canLink = (other: Row) =>
                        !!m &&
                        !other.excluded &&
                        !method(other) &&
                        available(other).some((v) => v.id === m.id)
                      const state = r.excluded
                        ? 'Excluído'
                        : issues(r) || (r.operator === none ? 'Sem critério aplicável' : 'Confirmado')
                      const proposal = suggestions(r.key, f?.unit)[0]
                      return (
                        <Fragment key={r.key}>
                          <tr onDragOver={event=>{
                            if(step===2&&!only&&dragKey)event.preventDefault()
                          }} onDrop={event=>{
                            event.preventDefault()
                            const from=d.rows.findIndex(item=>item.key===dragKey)
                            if(step===2&&!only&&from>=0&&from!==i)move(from,i-from)
                            drag('')
                          }}>
                            <td>
                              {step===2&&!only&&<button type="button" className="sheet-grip" draggable
                                aria-label={'Reordenar '+(f?.label||r.key)+' com as setas para cima ou para baixo'}
                                title="Arraste ou use as setas para mudar a ordem"
                                onDragStart={event=>{event.dataTransfer.setData('text/plain',r.key);drag(r.key)}}
                                onDragEnd={()=>drag('')}
                                onKeyDown={event=>{
                                  if(!['ArrowUp','ArrowDown'].includes(event.key))return
                                  event.preventDefault()
                                  const delta=event.key==='ArrowUp'?-1:1
                                  if(i+delta>=0&&i+delta<d.rows.length)move(i,delta)
                                }}
                                onClick={()=>toggle(r.key)}>⠿</button>}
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
                            <td>
                              {m ? (
                                <>{f?.method||m.definition.reference}<small>{describe(m)}</small></>
                              ) : proposal ? (
                                <small>Sugestão a confirmar · {proposal.code}</small>
                              ) : (
                                'Vincular procedimento local'
                              )}
                            </td>
                            <td>
                              {r.operator === none ? (
                                'Sem critério aplicável'
                              ) : r.operator && r.operator !== pending ? (
                                <>
                                  <b>
                                    {r.operator === 'Faixa'
                                      ? 'Faixa de ' + (r.lower || '…') + ' a ' + (r.upper || '…')
                                      : r.operator + ' ' + (r.upper || r.lower || '')}
                                  </b>{' '}
                                  {r.lower || r.upper ? f?.unit : ''}
                                  <small>{r.operator === 'Condicionado' ? r.condition : r.criterion}</small>
                                  {r.review && <small className="review-needed">A confirmar</small>}
                                </>
                              ) : (
                                <small>
                                  {!d.stage && (d.potability || stages(d.source).length)
                                    ? 'Escolher contexto'
                                    : 'Definir comparação'}
                                </small>
                              )}
                              {step === 3 && rule(r) && (
                                <small>
                                  {' '}
                                  ·{' '}
                                  {[rule(r)?.basis.source, r.edition, r.condition, r.expression].join(' · ')}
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
                                <div className="line-options">
                                  <b>{f?.label || r.key}</b>
                                  <button className="button" disabled={!i} onClick={() => move(i, -1)}>
                                    Subir
                                  </button>
                                  <button
                                    className="button"
                                    disabled={i === d.rows.length - 1}
                                    onClick={() => move(i, 1)}
                                  >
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
                                        const next = { ...r, ...reset, key: e.target.value }
                                        const list = available(next)
                                        change(r, {
                                          ...next,
                                          ...comparison(d, target(next)),
                                          method: list.length === 1 ? list[0].id : undefined,
                                        })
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
                                          review: false,
                                          ...comparison(d, target(next)),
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
                                <div className="line-edit">
                                  <div>
                                    <h3>1. Método analítico</h3>
                                    {!m && f && methods.some(candidate=>candidate.stage==='APPROVED' &&
                                      outputs(candidate).some(entry=>compatibleProcedure(f,entry) &&
                                        !permittedMethod(candidate.definition.name,entry.method||candidate.definition.reference,!!d.potability))) &&
                                      <p className="flow-callout">Há procedimentos aprovados fora do escopo desta ficha. Métodos de demonstração e técnicas incompatíveis com o uso escolhido ficam fora da seleção. Confira a finalidade ou selecione um procedimento operacional compatível.</p>}
                                    {f && (
                                      <ProcedurePicker
                                        field={f}
                                        approved={available(r)}
                                        selected={m}
                                        others={options(r)}
                                        pick={(id) => change(r, { method: id })}
                                        applyOthers={
                                          m && selected.some(canLink)
                                            ? () =>
                                                patch({
                                                  rows: d.rows.map((other) =>
                                                    canLink(other) ? { ...other, method: m.id } : other,
                                                  ),
                                                })
                                            : undefined
                                        }
                                        configure={(code, existing) => {
                                          if (persist()) configure(f, code, existing)
                                        }}
                                      />
                                    )}
                                  </div>
                                  <div>
                                    <h3>2. Critério de comparação</h3>
                                    {r.review && (
                                      <p>Confira a aplicabilidade da sugestão e os valores abaixo.</p>
                                    )}
                                    {criterion(r) === pending && <small>{guidance(d.source)}</small>}
                                    {comparison(d, f) && !r.review && (
                                      <button
                                        className="button"
                                        onClick={() => {
                                          const next = comparison(d, f)!
                                          if (
                                            !r.operator ||
                                            window.confirm(
                                              'Substituir ' +
                                                criterion(r) +
                                                ' por ' +
                                                [next.operator, next.lower, next.upper, next.criterion]
                                                  .filter(Boolean)
                                                  .join(' ') +
                                                '?',
                                            )
                                          )
                                            change(r, next)
                                        }}
                                      >
                                        Recarregar sugestão do serviço
                                      </button>
                                    )}
                                    <div className="sheet-fields">
                                      <label>
                                        Comparação
                                        <select
                                          value={r.operator || pending}
                                          onChange={(e) =>
                                            change(r, {
                                              ...reset,
                                              review: ![none, pending].includes(e.target.value),
                                              operator: e.target.value,
                                              source: r.source || d.source,
                                              expression:
                                                r.expression ||
                                                [f?.label, f?.unit].filter(Boolean).join(' · ').slice(0, 100),
                                              condition:
                                                r.condition ||
                                                [d.stage, d.context].filter(Boolean).join(' · '),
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
                                            'Superior a',
                                            'Inferior a',
                                            'Presença exigida',
                                            'Série estatística',
                                            ...(comparison(d, f)?.operator === 'Máximo por pH'
                                              ? ['Máximo por pH']
                                              : []),
                                            ...(comparison(d, f)?.operator === 'Máximo por ambiente'
                                              ? ['Máximo por ambiente']
                                              : []),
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
                                      {r.operator === none && (
                                        <label>
                                          Justificativa obrigatória
                                          <textarea
                                            maxLength={500}
                                            value={r.noCriterionReason || ''}
                                            onChange={(e) => change(r, { noCriterionReason: e.target.value })}
                                          />
                                        </label>
                                      )}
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
                                              (key === 'lower' &&
                                                !['Faixa', 'Superior a', 'Mínimo'].includes(r.operator!)) ||
                                              (key === 'upper' &&
                                                !['Faixa', 'Inferior a', 'Máximo'].includes(r.operator!))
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
                                                {key === 'condition' || key === 'source' ? (
                                                  <textarea
                                                    rows={key === 'condition' ? 3 : 2}
                                                    maxLength={key === 'condition' ? 500 : 160}
                                                    value={r[key] || ''}
                                                    onChange={(e) =>
                                                      change(r, { [key]: e.target.value, review: true })
                                                    }
                                                  />
                                                ) : (
                                                  <input
                                                    maxLength={[23, 23, 160, 120, 60, 500, 100][j]}
                                                    value={r[key] || ''}
                                                    onChange={(e) =>
                                                      change(r, { [key]: e.target.value, review: true })
                                                    }
                                                  />
                                                )}
                                              </label>
                                            )
                                          })}
                                          {r.review && (
                                            <button
                                              className="button"
                                              disabled={!rule({ ...r, review: false })}
                                              onClick={() => change(r, { review: false })}
                                            >
                                              <CheckCircle2 size={15} /> Confirmar critério
                                            </button>
                                          )}
                                          {!rule({ ...r, review: false }) && (
                                            <p>
                                              Informe a fonte geral, o contexto e os detalhes da regra.
                                              Confira a faixa e os valores.
                                            </p>
                                          )}
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                <button className="button" onClick={() => toggle('')}>
                                  Fechar detalhes
                                </button>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {step === 3 && (pendingCount > 0 || blocked) && (
                <p className="flow-callout" role="status">
                  Para publicar, volte à montagem e resolva as pendências destacadas.{' '}
                  {selected.length - covered} sem método aprovado ·{' '}
                  {selected.filter((r) => criterion(r) === pending).length} sem critério revisado.
                </p>
              )}
              <div className="setup-tools sheet-footer">
                <button
                  className="button"
                  onClick={() => (step === 2 ? go(d.previousId ? 4 : 1) : patch({ step: 2 }))}
                >
                  Voltar
                </button>
                {step === 2 ? (
                  <button
                    className="button primary"
                    onClick={() => {
                      patch({ step: 5 })
                      document.querySelector('.analysis-flow')?.scrollIntoView()
                    }}
                  >
                    Conferir e publicar
                  </button>
                ) : (
                  <button
                    className="button primary"
                    disabled={sync.dirty || !sync.base || blocked || !!pendingCount || busy}
                    onClick={publish}
                  >
                    Publicar ficha
                  </button>
                )}
              </div>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </>
  )
}
