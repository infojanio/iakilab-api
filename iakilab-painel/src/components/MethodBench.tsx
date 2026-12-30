import { SubmitBenchBatch } from './SubmitBenchBatch'
import { submissionIssue, type ReviewTarget } from '../services/bench-submission'
import {AssayConsumption} from './AssayConsumption'
import {mapWorksheet} from '../services/worksheet'
import { reviewResults, reviewGroups } from '../services/bench-assessment'
import {analyticalLabel,compatibleProcedure} from '../services/analytical'
import { PackagePlanning } from './BenchPackages'
import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type ReactNode,
  type SetStateAction,
} from 'react'
import {
  benchService, planned, outputs, inputsFor,
  emptyReadings,
  type Assay,
  type BatchResult,
  type BenchResultDetail,
  type BenchReadings,
  type BenchSample,
  type BenchView,
  type Method,
  benchMatrix,
} from '../services/bench'
import {
  orderSampleKind,
  type OrderReportKind,
} from '../services/order-report-draft'
import { Link } from 'react-router-dom'
import { Panel, usePaths } from './common'
import { BenchMemory } from './BenchMemory'

const stages = {
  DRAFT: 'Em preenchimento',
  IN_REVIEW: 'Aguardando revisão',
  RETURNED: 'Devolvida',
  APPROVED: 'Aprovada',
}
const accepted = (sample: BenchSample) =>
  ['ACCEPTED', 'ACCEPTED_WITH_RESERVATION'].includes(
    sample.inspectionDecision ?? '',
  )

const steps = [
  {
    title: 'Planejar ensaios',
    help: 'Atribua às amostras os métodos que serão executados.',
  },
  {
    title: 'Preencher fichas',
    help: 'Registre as leituras e confira os cálculos antes de enviar para revisão.',
  },
  {
    title: 'Revisar resultados',
    help: 'Confira as leituras, os alertas e a memória de cálculo da revisão enviada.',
  },
  {
    title: 'Preparar laudo',
    help: 'Selecione os resultados aprovados que entram no documento.',
  },
] as const
type Step = 0 | 1 | 2 | 3
type ReviewDecision = 'submit' | 'approve' | 'return'
export type BenchItem = { sample: BenchSample; assay: Assay; method: Method }
export function staleSoilSource(assay: Assay, items: BenchItem[]) {
  const pin = assay.records[0]?.snapshot.original.soilSource
  if (!pin) return false
  const source = items.find(
    (item) =>
      item.assay.id === pin.assayId && item.sample.id === assay.sampleId,
  )
  return (
    source?.assay.revision !== pin.revision ||
    source.assay.records[0]?.stage !== 'APPROVED'
  )
}
type LocalReadings = Record<
  string,
  { revision: number; readings: BenchReadings }
>
type GradeDrafts = Record<
  string,
  { paste: string; reverse: boolean; excluded: string[]; pasteOrder?: string }
>

function AssayState({ assay }: { assay: Assay }) {
  const stage = assay.records[0]?.stage
  return (
    <span
      className={
        'bench-state bench-state-' + (stage?.toLowerCase() ?? 'pending')
      }
    >
      {stage ? stages[stage] : 'Aguardando preenchimento'}
    </span>
  )
}
const methodContext = (method: Method,assay:Assay) =>
  outputs(method).filter(f=>!assay.parameterKeys?.length||assay.parameterKeys.includes(f.key))
    .map(f=>[f.label,f.unit].filter(Boolean).join(' ')).join(', ') || method.definition.reference
const fillable = (assay: Assay) =>
  !assay.records[0] || ['DRAFT', 'RETURNED'].includes(assay.records[0].stage)
const countLabel = (count: number, singular: string, plural: string) =>
  count + ' ' + (count === 1 ? singular : plural)

export function MethodBench({
  orderId,
  lab,
  matrix,
  onAssayChanged,
  report,
  legacy,
  initialStep,
  originSampleId,
  header,
  navigation,
}: {
  orderId: string
  lab?: string
  matrix: OrderReportKind
  onAssayChanged: () => void
  report: (
    samples: BenchSample[],
    items: BenchItem[],
    openSheet: (item: BenchItem) => void,
  ) => ReactNode
  legacy?: ReactNode
  initialStep?: Step
  originSampleId?: string
  header: ReactNode
  navigation: ReactNode
}) {
  const { base } = usePaths()
  const originRow = useRef<HTMLTableRowElement>(null)
  const [chosenStep, setChosenStep] = useState<Step>()
  const [view, setView] = useState<BenchView>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(0)
  const [editors, setEditors] = useState<
    Partial<Record<1 | 2, { methodId: string; ids: string[] }>>
  >({})
  const recoveryKey=JSON.stringify(['bench-pending',lab,orderId,matrix])
  const [local, setLocal] = useState<LocalReadings>({})
  const [recovery,setRecovery]=useState<LocalReadings>()
  const [storageIssue,setStorageIssue]=useState(false)
  const [queueFilter,filterQueue]=useState('')
  const [queueQuery,searchQueue]=useState('')
  const [reviewFilter,filterReview]=useState('')
  useEffect(()=>{
    try{
      const backup=sessionStorage.getItem(recoveryKey)
      if(backup)setRecovery(JSON.parse(backup))
    }catch{setStorageIssue(true)}
  },[recoveryKey])
  useEffect(()=>{
    if(recovery)return
    const pending=Object.keys(local).length
    try{
      if(pending)sessionStorage.setItem(recoveryKey,JSON.stringify(local))
      else if(view)sessionStorage.removeItem(recoveryKey)
    }catch{setStorageIssue(true)}
    if(!pending)return
    function leave(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',leave)
    return ()=>window.removeEventListener('beforeunload',leave)
  },[local,recovery,recoveryKey,view])
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [grades, setGrades] = useState<GradeDrafts>({})
  const [feedback, setFeedback] = useState('')
  const [handoff, setHandoff] = useState<{
    step: Step
    title: string
    help: string
  }>()
  const handoffRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    handoffRef.current?.focus()
  }, [handoff])
  const api = benchService(lab)
  useEffect(() => {
    let active = true
    benchService(lab)
      .get(orderId)
      .then((value) => {
        if (active) setView(value)
      })
      .catch((error) => {
        if (active) setError(error.message)
      })
    return () => {
      active = false
    }
  }, [lab, orderId, retry])
  function reload() {
    setError('')
    setRetry((value) => value + 1)
  }
  async function run(
    action: () => Promise<unknown>,
    refresh = true,
    assayChanged = false,
  ) {
    setBusy(true)
    setError('')
    try {
      const result = await action()
      if (refresh) {
        const next = await api.get(orderId)
        setView(next)
        if (assayChanged) onAssayChanged()
        if (result && typeof result === 'object' && 'id' in result)
          return (
            next.methods.find((method) => method.id === result.id) ?? result
          )
      }
      return result
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Falha ao atualizar a bancada.',
      )
    } finally {
      setBusy(false)
    }
  }
  const methods =
    view?.methods.filter(
      (method) => benchMatrix(method.definition) === matrix,
    ) ?? []
  const samples =
    view?.order?.samples.filter(
      (sample) => orderSampleKind(sample.type) === matrix,
    ) ?? []
  const items = samples.flatMap((sample) =>
    sample.benchAssays.flatMap((assay) => {
      const method = methods.find((row) => row.id === assay.methodId)
      return method ? [{ sample, assay, method }] : []
    }),
  )
  const approvedMethods = methods.filter(
    (method) => method.stage === 'APPROVED',
  )
  const draftCount = methods.filter((method) => method.stage === 'DRAFT').length
  const reviewCount = methods.filter(
    (method) => method.stage === 'REVIEW',
  ).length
  const planningBlocked =
    samples.length > 0 &&
    samples.every((sample) => sample.inspectionDecision === 'REJECTED')
  const acceptedWithoutAssay = samples.filter(
    (sample) => accepted(sample) && !sample.benchAssays.length,
  )
  const matrixLabel = matrix === 'SOIL' ? 'solo' : 'água e efluentes'
  const catalogUrl = (sampleId?: string) =>
    base +
    '/bench-methods?' +
    new URLSearchParams({
      matriz: matrix,
      origem: matrix,
      os: orderId,
      ...(lab && { laboratorio: lab }),
      ...(sampleId && { amostra: sampleId }),
    })
  const eligible = items.filter(({ sample }) => accepted(sample))
  const planning = samples.filter(
    (sample) =>
      sample.inspectionDecision !== 'REJECTED' && !sample.benchAssays.length,
  )
  const filling = eligible.filter(({ assay }) => fillable(assay))
  const reviewing = eligible.filter(
    ({ assay }) => assay.records[0]?.stage === 'IN_REVIEW',
  )
  const reviewSummary=eligible.filter(({assay})=>['IN_REVIEW','RETURNED','APPROVED'].includes(assay.records[0]?.stage))
  const approved = eligible.filter(
    ({ assay }) => assay.records[0]?.stage === 'APPROVED',
  )
  const step =
    chosenStep ??
    initialStep ??
    (view?.canReview && reviewing.length
      ? 2
      : filling.length
        ? 1
        : planning.length
          ? 0
          : reviewing.length
            ? 2
            : approved.length
              ? 3
              : 0)
  const originVisible =
    step === 0 && samples.some((sample) => sample.id === originSampleId)
  useEffect(() => {
    if (originVisible) originRow.current?.focus()
  }, [originVisible, originSampleId])
  const editor = step === 1 || step === 2 ? editors[step] : undefined
  const columns = eligible.filter(
    ({ assay }) =>
      editor?.ids.includes(assay.id) &&
      (step !== 1 || assay.records[0]?.stage !== 'IN_REVIEW'),
  )
  const selectedMethod = methods.find(
    (method) => method.id === editor?.methodId,
  )
  const counts = [
    countLabel(planning.length, 'amostra sem ensaio', 'amostras sem ensaio'),
    countLabel(filling.length, 'ficha pendente', 'fichas pendentes'),
    countLabel(
      reviewing.length,
      'resultado em revisão',
      'resultados em revisão',
    ),
    countLabel(approved.length, 'ensaio aprovado', 'ensaios aprovados'),
  ]
  function open(target: 1 | 2, method: Method, rows: BenchItem[]) {
    setError('')
    setHandoff(undefined)
    setChosenStep(target)
    setEditors((current) => ({
      ...current,
      [target]: {
        methodId: method.id,
        ids: rows.slice(0, 40).map(({ assay }) => assay.id),
      },
    }))
  }
  function openNext(target: 1 | 2, rows: BenchItem[]) {
    if (rows[0]) open(target, rows[0].method, [rows[0]])
  }
  async function submitSelected(rows: ReviewTarget[], note?: string) {
    if (!selectedMethod || busy || rows.some(row => local[row.assayId])) return
    const reply = await run(() => api.send({
      action: 'submit-batch', orderId, methodId: selectedMethod.id, rows, note,
    }), true, true)
    if (!reply) return
    const remaining = editors[1]?.ids.filter(id => !rows.some(row => row.assayId === id)) ?? []
    setEditors(current => ({
      ...current, 1: remaining.length ? { methodId: selectedMethod.id, ids: remaining } : undefined,
      2: undefined,
    }))
    setChosenStep(remaining.length ? 1 : 2)
    setHandoff({
      step: remaining.length ? 1 : 2,
      title: rows.length === 1 ? 'Uma ficha enviada para revisão.' : rows.length + ' fichas enviadas para revisão.',
      help: remaining.length ? 'Continue preenchendo as demais amostras.' : 'Confira a fila de revisão.',
    })
  }
  const summary = reviewResults(step === 2 ? reviewSummary : [])
  const visibleResults = summary.rows.filter(({assessment,priority}) =>
    !reviewFilter || assessment.status === reviewFilter || reviewGroups[priority] === reviewFilter)

  async function review(item: BenchItem, decision: ReviewDecision) {
    const { assay, sample, method } = item
    const result = await run(
      () =>
        api.send({
          action: 'review',
          orderId,
          assayId: assay.id,
          revision: assay.revision,
          decision,
          ...(decision !== 'submit' && notes[assay.id]?.trim() && { note: notes[assay.id].trim() }),
        }),
      true,
      true,
    )
    if (!result) return
    const code = sample.identification
    if (decision === 'submit') {
      setEditors((current) => {
        const fillingEditor = current[1]
        if (!fillingEditor) return current
        const ids = fillingEditor.ids.filter((id) => id !== assay.id)
        return {
          ...current,
          1: ids.length ? { ...fillingEditor, ids } : undefined,
        }
      })
      if(editors[1]?.ids.some(id=>id!==assay.id)){
        setHandoff({step:1,title:'Amostra '+code+' enviada para revisão.',help:'Continue preenchendo as demais amostras ou abra a revisão.'})
        return
      }
      if (view?.canReview) open(2, method, [item])
      else {
        setEditors((current) => ({ ...current, 2: undefined }))
        setChosenStep(2)
      }
      setHandoff({
        step: 2,
        title: `Resultado da amostra ${code} enviado para revisão.`,
        help: view?.canReview
          ? 'Confira a ficha enviada abaixo. Depois, aprove o resultado ou devolva a ficha com um motivo.'
          : 'A equipe autorizada agora pode revisar o resultado. Acompanhe a situação aqui ou continue preenchendo outras fichas.',
      })
      return
    }
    setNotes((current) => ({ ...current, [assay.id]: '' }))
    if (decision === 'return') {
      open(1, method, [item])
      setHandoff({
        step: 1,
        title: `Ficha da amostra ${code} devolvida para correção.`,
        help: 'Confira o motivo da devolução na fila. Corrija as leituras, salve o rascunho e envie para revisão novamente.',
      })
      return
    }
    const remaining = reviewing.filter((row) => row.assay.id !== assay.id)
    const next = remaining.length
      ? 2
      : filling.length
        ? 1
        : planning.length
          ? 0
          : 3
    setEditors((current) => ({ ...current, 2: undefined }))
    setChosenStep(next)
    setHandoff({
      step: next,
      title: `Resultado da amostra ${code} aprovado.`,
      help: [
        'Atribua os ensaios que ainda faltam para as outras amostras.',
        'Preencha e envie as fichas pendentes antes de concluir a bancada.',
        'Ainda há resultados para revisar. Escolha o próximo na fila abaixo.',
        'Selecione os resultados aprovados ao criar o laudo ou abra o rascunho vinculado a esta OS.',
      ][next],
    })
  }
  const action =
    step === 1 && filling.length > 0 ? (
      <button
        className="button primary"
        disabled={busy}
        onClick={() => openNext(1, filling)}
      >
        Preencher próxima ficha
      </button>
    ) : step === 2 && view?.canReview && reviewing.length > 0 && !editor ? (
      <button
        className="button primary"
        disabled={busy}
        onClick={() => openNext(2, reviewing)}
      >
        Conferir próxima revisão
      </button>
    ) : undefined
  return (
    <>
      <div className="bench-workspace-header">
        {header}
        {view && (
          <Link className="button" to={catalogUrl(originSampleId)}>
            Gerenciar métodos
          </Link>
        )}
      </div>
      {navigation}
      {storageIssue&&<p role="alert">Recuperação local indisponível. Aguarde a confirmação do servidor antes de sair.</p>}
      {view&&recovery&&<div className="resume-sheet">
        <span>Há leituras locais não sincronizadas nesta OS.</span>
        <button className="button" onClick={()=>{setLocal(recovery);setRecovery(undefined)}}>Recuperar leituras</button>
        <button className="button" onClick={()=>{if(window.confirm('Descartar as leituras não sincronizadas?'))setRecovery(undefined)}}>Descartar cópia local</button>
      </div>}
      {!view && !error && <p role="status">Consultando a bancada…</p>}
      {error && (
        <p className="error" role="alert">
          {error}{' '}
          <button disabled={busy} onClick={reload}>
            Recarregar dados
          </button>
        </p>
      )}
      {view && !recovery && (
        <div>
          <nav className="bench-step-nav" aria-label="Etapas da análise">
            {steps.map(({ title }, index) => (
              <button
                type="button"
                className="button"
                key={title}
                disabled={busy}
                aria-current={index === step ? 'step' : undefined}
                onClick={() => {
                  setError('')
                  setHandoff(undefined)
                  setChosenStep(index as Step)
                }}
              >
                <strong>
                  {index + 1}. {title}
                </strong>
                <small>{counts[index]}</small>
              </button>
            ))}
          </nav>
          <Panel
            title={steps[step].title}
            subtitle={steps[step].help}
            action={action}
          >
            {handoff?.step === step && (
              <div
                className="bench-plan-next"
                ref={handoffRef}
                tabIndex={-1}
                role="status"
              >
                <div>
                  <p>
                    <strong>{handoff.title}</strong>
                  </p>
                  <p>{handoff.help}</p>
                </div>
                {step===1&&editors[1]&&<div className="order-row-actions">
                  <button className="button" onClick={()=>setHandoff(undefined)}>Continuar preenchendo</button>
                  <button className="button" onClick={()=>{setHandoff(undefined);setChosenStep(2)}}>Abrir revisão</button>
                  <button className="button" onClick={()=>{setHandoff(undefined);setEditors(old=>({...old,1:undefined}))}}>Voltar para a fila</button>
                </div>}
                {step === 2 && !view.canReview && filling.length > 0 && (
                  <button
                    className="button primary"
                    disabled={busy}
                    onClick={() => openNext(1, filling)}
                  >
                    Preencher próxima ficha
                  </button>
                )}
              </div>
            )}
            {step === 0 && (
              <>
                <PackagePlanning
                  contracted={view.order?.contractedPackage?.definition.matrix===matrix?view.order.contractedPackage:undefined}
                  packages={view.packages.filter(
                    (p) => p.definition.matrix === matrix,
                  )}
                  methods={methods}
                  samples={samples.filter(accepted)}
                  busy={busy}
                  catalog={catalogUrl(originSampleId)}
                  initial={originSampleId}
                  assign={async (body) => {
                    if (
                      await run(
                        () =>
                          api.send({
                            action: 'assign-package',
                            orderId,
                            ...body,
                          }),
                        true,
                        true,
                      )
                    )
                      setFeedback(
                        'Pacote confirmado. Confira as fichas atribuídas abaixo.',
                      )
                  }}
                />
                {!!approvedMethods.some(
                  (method) => method.definition.reportPanel,
                ) && (
                  <PanelPlanning
                    title="Planejamento individual por painel"
                    methods={approvedMethods.filter(
                      (method) => method.definition.reportPanel,
                    )}
                    samples={samples.filter(accepted)}
                    allMethods={methods}
                    busy={busy}
                    assign={async (methodId, sampleIds, parameterKeys) => {
                      if (
                        await run(
                          () =>
                            api.send({
                              action: 'assign-panel',
                              orderId,
                              methodId,
                              sampleIds,
                              parameterKeys,
                            }),
                          true,
                          true,
                        )
                      )
                        setFeedback(
                          'Painel atribuído. Confira os ensaios na tabela e abra as fichas para registrar os resultados.',
                        )
                    }}
                  />
                )}
                {planningBlocked && (
                  <p>
                    As amostras desta matriz foram rejeitadas. Consulte a
                    inspeção da OS para acompanhar a recoleta.
                  </p>
                )}
                {samples.length > 0 &&
                  !planningBlocked &&
                  (acceptedWithoutAssay.length > 0 ||
                    approvedMethods.length > 0) && (
                    <div className="bench-plan-next">
                      <div>
                        {acceptedWithoutAssay.length > 0 && (
                          <p>
                            <strong>
                              {acceptedWithoutAssay.length === 1
                                ? 'A amostra ' +
                                  acceptedWithoutAssay[0].identification +
                                  ' foi aceita e está sem ensaio.'
                                : acceptedWithoutAssay.length +
                                  ' amostras aceitas estão sem ensaio.'}
                            </strong>{' '}
                            {approvedMethods.length > 0
                              ? 'Escolha e atribua um método na tabela para abrir a ficha de bancada.'
                              : 'A ficha de bancada fica disponível após a atribuição de um método aprovado.'}
                          </p>
                        )}
                        {approvedMethods.length > 0 &&
                          !acceptedWithoutAssay.length && (
                            <p>
                              {items.length
                                ? 'Abra uma ficha atribuída ou escolha outro método compatível para a amostra.'
                                : 'Planeje os ensaios pelas amostras da tabela. O preenchimento fica disponível após o aceite.'}
                            </p>
                          )}
                      </div>
                    </div>
                  )}
                {feedback && <p role="status">{feedback}</p>}
                {!samples.length && (
                  <p>Esta OS não tem amostras desta matriz.</p>
                )}
                {samples.length > 0 && (
                  <div className="table-wrap">
                    <table className="bench-queue-table">
                      <thead>
                        <tr>
                          <th>Código analítico</th>
                          <th>Recebimento</th>
                          <th>Ensaios atribuídos</th>
                          <th>Atribuição</th>
                        </tr>
                      </thead>
                      <tbody>
                        {samples.map((sample) => {
                          const sampleItems = items.filter(
                            (item) => item.sample.id === sample.id,
                          )
                          const available = approvedMethods.filter(
                            (method) =>
                              (!method.definition.reportPanel ||
                                accepted(sample)) &&
                              !sampleItems.some(
                                (item) =>
                                  item.method.familyId === method.familyId,
                              ),
                          )
                          const rejected =
                            sample.inspectionDecision === 'REJECTED'
                          const isOrigin = originSampleId === sample.id
                          return (
                            <tr
                              key={sample.id}
                              ref={isOrigin ? originRow : undefined}
                              tabIndex={isOrigin ? -1 : undefined}
                              className={
                                isOrigin ? 'bench-origin-row' : undefined
                              }
                            >
                              <th scope="row">
                                {sample.identification}
                                {sample.depth && (
                                  <small className="cell-sub">
                                    {sample.depth}
                                  </small>
                                )}
                                {isOrigin && (
                                  <small className="cell-sub">
                                    Amostra de origem do catálogo
                                  </small>
                                )}
                              </th>
                              <td>
                                {rejected
                                  ? 'Rejeitada · recoleta'
                                  : sample.inspectionDecision ===
                                      'ACCEPTED_WITH_RESERVATION'
                                    ? 'Aceita com ressalva'
                                    : accepted(sample)
                                      ? 'Aceita'
                                      : 'Aguardando inspeção'}
                                {sample.inspectionReason && (
                                  <small className="cell-sub">
                                    {sample.inspectionReason}
                                  </small>
                                )}
                              </td>
                              <td>
                                {sampleItems.length
                                  ? sampleItems.map((item) => (
                                      <div
                                        className="bench-plan-assay"
                                        key={item.assay.id}
                                      >
                                        <strong>
                                          {item.method.definition.name} · v
                                          {item.method.version}
                                        </strong>
                                        {item.assay.package && (
                                          <small className="cell-sub">
                                            {item.assay.package.definition.name}{' '}
                                            · v{item.assay.package.version}
                                          </small>
                                        )}
                                        <small className="cell-sub">
                                          {item.method.definition.reference}
                                        </small>
                                        {!!item.assay.parameterKeys?.length && (
                                          <details>
                                            <summary>
                                              {item.assay.parameterKeys.length}{' '}
                                              parâmetros planejados
                                            </summary>
                                            <p>
                                              {outputs(item.method)
                                                .filter((field) =>
                                                  item.assay.parameterKeys?.includes(
                                                    field.key,
                                                  ),
                                                )
                                                .map((field) => field.label)
                                                .join(' · ')}
                                            </p>
                                          </details>
                                        )}
                                        <div className="order-row-actions">
                                          <AssayState assay={item.assay} />
                                          {staleSoilSource(
                                            item.assay,
                                            items,
                                          ) && (
                                            <button
                                              className="button small"
                                              disabled={busy}
                                              onClick={() =>
                                                open(1, item.method, [item])
                                              }
                                            >
                                              Atualizar origem dos indicadores
                                            </button>
                                          )}
                                          {accepted(sample) && (
                                            <button
                                              className={
                                                fillable(item.assay)
                                                  ? 'button primary small'
                                                  : 'button small'
                                              }
                                              disabled={busy}
                                              onClick={() =>
                                                open(
                                                  fillable(item.assay) ? 1 : 2,
                                                  item.method,
                                                  [item],
                                                )
                                              }
                                            >
                                              {fillable(item.assay)
                                                ? 'Preencher ficha'
                                                : 'Conferir ficha'}
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    ))
                                  : 'Sem ensaios atribuídos'}
                              </td>
                              <td>
                                {rejected ? (
                                  'Atribuição bloqueada pela inspeção'
                                ) : !available.length ? (
                                  <div>
                                    <p>
                                      {!accepted(sample) &&
                                      approvedMethods.some(
                                        (method) =>
                                          method.definition.reportPanel,
                                      )
                                        ? 'Conclua a inspeção para atribuir um painel.'
                                        : `Nenhum ${sampleItems.length ? 'outro ' : ''}método de ${matrixLabel} aprovado está disponível para esta amostra.`}
                                      {!approvedMethods.length && draftCount > 0
                                        ? ' ' +
                                          (draftCount === 1
                                            ? 'Há 1 método em rascunho.'
                                            : `Há ${draftCount} métodos em rascunho.`)
                                        : ''}
                                      {!approvedMethods.length &&
                                      methods.length > 0 &&
                                      !draftCount &&
                                      !reviewCount
                                        ? ' As versões cadastradas estão arquivadas.'
                                        : ''}
                                      {!approvedMethods.length &&
                                      reviewCount > 0
                                        ? ' ' +
                                          (reviewCount === 1
                                            ? 'Há 1 versão aguardando aprovação.'
                                            : `Há ${reviewCount} versões aguardando aprovação.`)
                                        : ''}
                                    </p>
                                    {(accepted(sample) ||
                                      !approvedMethods.length) && (
                                      <>
                                        {!view.canManage && (
                                          <p>
                                            Solicite uma versão aprovada ao
                                            administrador do laboratório.
                                          </p>
                                        )}
                                        <Link
                                          className="button small"
                                          to={catalogUrl(sample.id)}
                                        >
                                          Abrir catálogo de {matrixLabel}
                                        </Link>
                                      </>
                                    )}
                                  </div>
                                ) : (
                                  <SampleAssignment
                                    key={sample.id}
                                    sample={sample}
                                    methods={available}
                                    busy={busy}
                                    assign={async (method, parameterKeys) => {
                                      const command = method.definition
                                        .reportPanel
                                        ? {
                                            action: 'assign-panel',
                                            sampleIds: [sample.id],
                                            parameterKeys,
                                          }
                                        : {
                                            action: 'assign',
                                            sampleId: sample.id,
                                          }
                                      if (
                                        await run(
                                          () =>
                                            api.send({
                                              ...command,
                                              orderId,
                                              methodId: method.id,
                                            }),
                                          true,
                                          true,
                                        )
                                      ) {
                                        setFeedback(
                                          'Ensaio atribuído à amostra ' +
                                            sample.identification +
                                            '.',
                                        )
                                        return true
                                      }
                                      return false
                                    }}
                                  />
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
            {step === 1 && (
              <>
                {!filling.length && !columns.length && (
                  <div className="bench-plan-next">
                    <div>
                      <p>
                        <strong>
                          Nenhuma ficha pendente de preenchimento nesta matriz.
                        </strong>
                      </p>
                      {reviewing.length > 0 && (
                        <p>
                          As fichas enviadas estão na etapa Revisar resultados.
                        </p>
                      )}
                    </div>
                    {reviewing.length > 0 && (
                      <button
                        className="button primary"
                        disabled={busy}
                        onClick={() => {
                          setHandoff(undefined)
                          setChosenStep(2)
                        }}
                      >
                        Ir para revisão dos resultados
                      </button>
                    )}
                  </div>
                )}
                {!!filling.length&&<div className="order-row-actions">
                  <label className="field">Pesquisar na fila<input type="search" size={34} placeholder="Amostra, método ou parâmetro" value={queueQuery} onChange={e=>searchQueue(e.target.value)}/></label>
                  <label className="field">Situação<select value={queueFilter} onChange={e=>filterQueue(e.target.value)}>
                    <option value="">Todas as pendências</option><option value="waiting">Aguardando preenchimento</option><option value="DRAFT">Em preenchimento</option><option value="RETURNED">Devolvidas</option>
                  </select></label>
                </div>}
                {methods.map((method) => {
                  const group = filling.filter(
                    (item) => item.method.id === method.id&&(!queueFilter||queueFilter===(item.assay.records[0]?.stage??'waiting'))&&
                      [item.sample.identification,method.definition.name,methodContext(method,item.assay)].join(' ').toLowerCase().includes(queueQuery.trim().toLowerCase()),
                  )
                  return (
                    group.length > 0 && (
                      <section className="bench-method-group" key={method.id}>
                        <div className="bench-group-heading">
                          <div>
                            <h3>
                              {method.definition.name} · v{method.version}
                            </h3>
                            <small>{method.definition.reference}</small>
                          </div>
                          {group.length > 1 && (
                            <button
                              className="button"
                              disabled={busy}
                              onClick={() => open(1, method, group)}
                            >
                              Abrir grade ({Math.min(group.length, 40)}{' '}
                              amostras)
                            </button>
                          )}
                        </div>
                        {group.map(({ sample, assay }) => (
                          <div className="bench-queue-item" key={assay.id}>
                            <div>
                              <strong>{sample.identification}</strong>{' '}
                              <AssayState assay={assay} />
                              <small className="cell-sub">Planejado · {methodContext(method,assay)}</small>
                              {assay.records[0]?.stage === 'RETURNED' && (
                                <p>{assay.records[0].note}</p>
                              )}
                              {local[assay.id] && (
                                <small className="cell-sub">
                                  Alterações pendentes de salvar
                                </small>
                              )}
                            </div>
                            <button
                              className="button"
                              disabled={busy}
                              onClick={() =>
                                open(1, method, [{ sample, assay, method }])
                              }
                            >
                              Preencher ficha
                            </button>
                          </div>
                        ))}
                      </section>
                    )
                  )
                })}
              </>
            )}
            {step === 2 && (
              <>
                {!view.canReview &&
                  reviewing.length > 0 &&
                  handoff?.step !== 2 && (
                    <p>
                      Os resultados aguardam a equipe autorizada. Após a
                      aprovação, consulte os resultados na etapa Preparar laudo.
                    </p>
                  )}
                {!reviewing.length && (
                  <div className="bench-plan-next">
                    <div>
                      <p>Nenhum resultado aguardando revisão nesta matriz.</p>
                      {approved.length > 0 && (
                        <p>
                          Os resultados aprovados estão disponíveis na etapa
                          Preparar laudo.
                        </p>
                      )}
                    </div>
                    {approved.length > 0 && (
                      <button
                        className="button primary"
                        disabled={busy}
                        onClick={() => {
                          setHandoff(undefined)
                          setChosenStep(3)
                        }}
                      >
                        Ir para preparar laudo
                      </button>
                    )}
                  </div>
                )}
                {reviewSummary.length>0&&<div className="table-wrap">
                  <p role="status">{reviewSummary.length} ensaios · {visibleResults.length} de {summary.rows.length} resultados</p>
                  <div className="review-totals" role="group" aria-label="Resultados por avaliação">
                    {reviewGroups.map((group,index)=><button key={group} type="button"
                      aria-pressed={reviewFilter===group}
                      onClick={()=>filterReview(reviewFilter===group?'':group)}>
                      <strong>{summary.counts[index]}</strong> {group}
                    </button>)}
                  </div>
                  <label>Filtrar resultados <select value={reviewFilter} onChange={e=>filterReview(e.target.value)}>
                    <option value="">Todos</option><option>Fora do limite</option><option>Avaliação pendente</option><option>Inconclusivo</option>
                    <option>Critério a confirmar</option><option>Sem critério configurado</option><option>Dentro do limite</option>
                  </select></label>
                  <p>A aprovação técnica registra a revisão do ensaio. Um resultado fora do limite pode estar tecnicamente correto.</p>
                  <table>
                  <thead><tr><th>Amostra</th><th>Parâmetro</th><th>Original</th><th>Resultado</th><th>Unidade</th><th>Critério aplicável</th><th>Avaliação</th><th>Revisão</th><th>Ação</th></tr></thead>
                  <tbody>
                    {!visibleResults.length&&<tr><td colSpan={9}>Nenhum resultado para este filtro.</td></tr>}
                    {visibleResults.map(({item,row,assessment})=>{
                      return <tr key={item.assay.id+':'+row.key}>
                        <th scope="row">{item.sample.identification}</th><td>{row.label}</td><td>{item.assay.records[0].snapshot.original.cells[row.key]||"—"}</td><td>{row.display}</td>
                        <td>{row.unit||'—'}</td><td>{assessment.reference||'—'}</td>
                        <td><strong>{assessment.status}</strong>
                          {row.evaluation&&<small className="cell-sub">{row.evaluation}</small>}</td><td><AssayState assay={item.assay}/></td>
                        <td><button type="button" className="button small" disabled={busy}
                          onClick={()=>open(2,item.method,[item])}>Conferir ensaio</button></td>
                      </tr>
                    })}</tbody>
                </table></div>}
                {reviewing.filter(item=>!item.assay.records[0].snapshot.results.some(row=>row.display!==null)).map((item) => (
                  <div className="bench-queue-item" key={item.assay.id}>
                    <div>
                      <strong>{item.sample.identification}</strong> ·{' '}
                      {item.method.definition.name} · v{item.method.version}
                      <small className="cell-sub">
                        Revisão {item.assay.revision}
                        {item.sample.inspectionReason
                          ? ' · Ressalva: ' + item.sample.inspectionReason
                          : ''}
                      </small>
                    </div>
                    <span className="order-row-actions">
                      <AssayState assay={item.assay} />
                      <button
                        className="button"
                        disabled={busy}
                        onClick={() => open(2, item.method, [item])}
                      >
                        {view.canReview
                          ? 'Conferir revisão'
                          : 'Consultar resultado enviado'}
                      </button>
                    </span>
                  </div>
                ))}
                {approved.length > 0 && (
                  <details>
                    <summary>Resultados aprovados ({approved.length})</summary>
                    {approved.map((item) => (
                      <div className="bench-queue-item" key={item.assay.id}>
                        <span>
                          <strong>{item.sample.identification}</strong> ·{' '}
                          {item.method.definition.name} · v{item.method.version}{' '}
                          · revisão {item.assay.revision}
                        </span>
                        <div className="order-row-actions">
                          <button
                            className="button"
                            disabled={busy}
                            onClick={() => open(2, item.method, [item])}
                          >
                            Consultar ficha
                          </button>
                          <button
                            className="button"
                            disabled={busy}
                            onClick={() => open(1, item.method, [item])}
                          >
                            Registrar nova revisão
                          </button>
                        </div>
                      </div>
                    ))}
                  </details>
                )}
              </>
            )}
            {(step === 1 || step === 2) &&
              selectedMethod &&
              columns.length > 0 && (
                <BenchSheet devices={view.order?.devices??[]} lab={lab} reload={reload}
                  key={JSON.stringify([
                    step,
                    selectedMethod.id,
                    columns.map(({ assay }) => assay.id),
                  ])}
                  alternatives={approvedMethods}
                  method={selectedMethod}
                  orderNumber={view.order?.number ?? ''}
                  columns={columns}
                  busy={busy}
                  sources={items.filter(
                    (item) =>
                      item.method.definition.reportPanel === 'SOIL_PRIMARY',
                  )}
                  reviewing={step === 2}
                  canReview={view.canReview}
                  local={local}
                  setLocal={setLocal}
                  notes={notes}
                  setNotes={setNotes}
                  grades={grades}
                  setGrades={setGrades}
                  submitSelected={submitSelected}
                  onReview={(assay, sample, decision) =>
                    review({ assay, sample, method: selectedMethod }, decision)
                  }
                  send={(body, refresh) =>
                    run(() => api.send({ ...body, orderId }), refresh, true)
                  }
                />
              )}
            <div hidden={step !== 1}>{legacy}</div>
            {step === 3 &&
              report(samples, items, (item) =>
                open(
                  fillable(item.assay) || staleSoilSource(item.assay, items)
                    ? 1
                    : 2,
                  item.method,
                  [item],
                ),
              )}
          </Panel>
        </div>
      )}
    </>
  )
}

function SampleAssignment({
  sample,
  methods,
  busy,
  assign,
}: {
  sample: BenchSample
  methods: Method[]
  busy: boolean
  assign: (method: Method, keys: string[]) => Promise<boolean>
}) {
  const [methodId, setMethodId] = useState('')
  const [keys, setKeys] = useState<string[]>([])
  const method = methods.find((row) => row.id === methodId)
  return (
    <div>
      <select
        aria-label={'Método para ' + sample.identification}
        disabled={busy}
        value={method?.id ?? ''}
        onChange={(event) => {
          const next = methods.find((row) => row.id === event.target.value)
          setMethodId(next?.id ?? '')
          setKeys(
            next?.fields
              .filter((field) => field.required)
              .map((field) => field.key) ?? [],
          )
        }}
      >
        <option value="">Escolher método</option>
        {methods.map((row) => (
          <option key={row.id} value={row.id}>
            {row.definition.name} · v{row.version} · {row.definition.reference}
          </option>
        ))}
      </select>
      {method?.definition.reportPanel && (
        <details>
          <summary>Parâmetros do ensaio ({keys.length})</summary>
          <ParameterSelection
            method={method}
            keys={keys}
            setKeys={setKeys}
            busy={busy}
          />
        </details>
      )}
      <button
        className="button primary small"
        disabled={
          busy ||
          !method ||
          Boolean(method.definition.reportPanel && !keys.length)
        }
        onClick={async () => {
          if (method && (await assign(method, keys))) setMethodId('')
        }}
      >
        Atribuir ensaio
      </button>
    </div>
  )
}

function PanelPlanning({
  title,
  methods,
  allMethods,
  samples,
  busy,
  assign,
}: {
  title: string
  methods: Method[]
  allMethods: Method[]
  samples: BenchSample[]
  busy: boolean
  assign: (
    methodId: string,
    sampleIds: string[],
    parameterKeys: string[],
  ) => Promise<void>
}) {
  const [methodId, setMethodId] = useState('')
  const [sampleIds, setSampleIds] = useState<string[]>([])
  const [keys, setKeys] = useState<string[]>([])
  const method = methods.find((item) => item.id === methodId)
  const checkbox = (list: string[], key: string, checked: boolean) =>
    checked ? [...list, key] : list.filter((item) => item !== key)
  const eligible = samples.filter(
    (sample) =>
      !sample.benchAssays.some((assay) =>
        allMethods.some(
          (row) =>
            row.id === assay.methodId && row.familyId === method?.familyId,
        ),
      ),
  )
  const selected = eligible
    .filter((sample) => sampleIds.includes(sample.id))
    .map((sample) => sample.id)
  if (!samples.length) return null
  return (
    <details className="bench-method-group">
      <summary>Opções avançadas · {title}</summary>
      <label className="field">
        Versão aprovada do painel
        <select
          value={methodId}
          onChange={(event) => {
            const id = event.target.value
            setMethodId(id)
            setSampleIds([])
            setKeys(
              methods
                .find((row) => row.id === id)
                ?.fields.filter((field) => field.required)
                .map((field) => field.key) ?? [],
            )
          }}
        >
          <option value="">Selecione o painel</option>
          {methods.map((row) => (
            <option key={row.id} value={row.id}>
              {row.definition.name} · v{row.version} ·{' '}
              {row.definition.reference}
            </option>
          ))}
        </select>
      </label>
      {method && (
        <>
          <fieldset>
            <legend>Amostras aceitas</legend>
            {samples.map((sample) => {
              const assigned = !eligible.includes(sample)
              return (
                <label key={sample.id} className="order-row-actions">
                  <input
                    type="checkbox"
                    disabled={busy || assigned}
                    checked={assigned || selected.includes(sample.id)}
                    onChange={(event) => {
                      const checked = event.target.checked
                      setSampleIds((current) =>
                        checkbox(current, sample.id, checked),
                      )
                    }}
                  />
                  {sample.identification}
                  {assigned ? ' · Já atribuído' : ''}
                </label>
              )
            })}
          </fieldset>
          <ParameterSelection
            method={method}
            keys={keys}
            setKeys={setKeys}
            busy={busy}
          />
          <button
            className="button primary"
            disabled={
              busy || !selected.length || selected.length > 40 || !keys.length
            }
            onClick={() => void assign(method.id, selected, keys)}
          >
            Atribuir {keys.length} parâmetros a {selected.length} amostra(s)
          </button>
        </>
      )}
    </details>
  )
}

function ParameterSelection({
  method,
  keys,
  setKeys,
  busy,
}: {
  method: Method
  keys: string[]
  setKeys: Dispatch<SetStateAction<string[]>>
  busy: boolean
}) {
  return (
    <div className="bench-review-content">
      {(method.definition.reportPanel === 'SOIL_PRIMARY'
        ? (['PHYSICOCHEMICAL'] as const)
        : (['PHYSICOCHEMICAL', 'BACTERIOLOGICAL'] as const)
      ).map((group) => (
        <fieldset key={group}>
          <legend>
            {method.definition.reportPanel === 'SOIL_PRIMARY'
              ? 'Resultados primários'
              : group === 'PHYSICOCHEMICAL'
                ? 'Físico-químicos'
                : 'Bacteriológicos'}
          </legend>
          {method.fields
            .filter((field) => (field.group ?? 'PHYSICOCHEMICAL') === group)
            .map((field) => (
              <label key={field.key} className="order-row-actions">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={keys.includes(field.key)}
                  onChange={(event) => {
                    const checked = event.target.checked
                    setKeys((current) =>
                      checked
                        ? [...current, field.key]
                        : current.filter((key) => key !== field.key),
                    )
                  }}
                />
                {field.label}
                {field.unit ? ' · ' + field.unit : ''}
              </label>
            ))}
        </fieldset>
      ))}
    </div>
  )
}

type Send = (body: object, refresh?: boolean) => Promise<unknown>

function BenchSheet({devices,lab,reload,
  alternatives,method,
  orderNumber,
  columns,
  busy,
  canReview,
  reviewing,
  local,
  setLocal,
  notes,
  setNotes,
  grades,
  setGrades,
  send,
  onReview,
  submitSelected,
  sources,
}: {
  devices:NonNullable<NonNullable<BenchView['order']>['devices']>
  lab?:string;reload:()=>void
  alternatives:Method[]
  method: Method
  orderNumber: string
  columns: { assay: Assay; sample: BenchSample }[]
  busy: boolean
  canReview: boolean
  reviewing: boolean
  send: Send
  local: LocalReadings
  setLocal: Dispatch<SetStateAction<LocalReadings>>
  notes: Record<string, string>
  setNotes: Dispatch<SetStateAction<Record<string, string>>>
  grades: GradeDrafts
  setGrades: Dispatch<SetStateAction<GradeDrafts>>
  sources: BenchItem[]
  submitSelected: (rows:ReviewTarget[],note?:string)=>Promise<void>
  onReview: (
    assay: Assay,
    sample: BenchSample,
    decision: ReviewDecision,
  ) => Promise<void>
}) {
  const gradeKey = JSON.stringify(columns.map(({ assay }) => assay.id))
  const grade = grades[gradeKey] ?? { paste: '', reverse: false, excluded: [] }
  const { paste, reverse } = grade
  const updateGrade = (patch: Partial<GradeDrafts[string]>) =>
    setGrades((current) => ({ ...current, [gradeKey]: { ...grade, ...patch } }))
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [])
  const visibleColumns = columns.filter(
    ({ assay }) => !grade.excluded.includes(assay.id),
  )
  const displayedColumns = reverse
    ? [...visibleColumns].reverse()
    : visibleColumns
  const panel = Boolean(method.definition.reportPanel)
  const applicable = (assay: Assay, key: string) =>
    planned(method,assay,key)
  const auxiliary=(assay:Assay,key:string)=>assay.package?.definition.items
    .find(item=>item.familyId===method.familyId)?.parameters.some(p=>p.key===key&&p.auxiliary)
  const needsSource=(assay:Assay)=>method.definition.kind==='SOIL'&&!!assay.parameterKeys?.length&&
    assay.package?.definition.items.some(item=>item.parameters.some(p=>p.key.startsWith('soil-')))
  const fields = method.fields.filter((field) =>
    displayedColumns.some(({ assay }) => applicable(assay, field.key)),
  )
  const clearLocal = () =>
    setLocal((current) =>
      Object.fromEntries(
        Object.entries(current).filter(
          ([id]) => !displayedColumns.some(({ assay }) => assay.id === id),
        ),
      ),
    )
  const [mapping, setMapping] =
    useState<
      {
        assayId: string
        sampleId: string
        revision: number
        readings: BenchReadings
      }[]
    >()
  const [result, setResult] = useState<BatchResult>()
  const [failedSave,failSave]=useState<LocalReadings>()
  const [notice, setNotice] = useState('')
  const current = (assay: Assay) =>
    local[assay.id] ?? {
      revision: assay.revision,
      readings: assay.records[0]?.snapshot.original ?? emptyReadings(),
    }
  const pasteOrder = JSON.stringify(
    displayedColumns.map(({ assay }) => assay.id),
  )
  const rows = displayedColumns.map(({ assay, sample }) => ({
    assayId: assay.id,
    sampleId: sample.id,
    ...current(assay),
  }))
  const calculationFor = (assay: Assay) =>
    result?.rows.find((row) => row.assayId === assay.id)?.calculation ??
    assay.records[0]?.snapshot
  const calculatedFields = new Map(
    columns.flatMap(
      ({ assay }) =>
        calculationFor(assay)?.results.map((row) => [row.key, row] as const) ??
        [],
    ),
  )
  const editable =
    !reviewing &&
    columns.every(({ assay }) => assay.records[0]?.stage !== 'IN_REVIEW')
  const update = (assayId: string, readings: BenchReadings) => {
    const assay = columns.find((item) => item.assay.id === assayId)!.assay
    setLocal({
      ...local,
      [assayId]: { revision: current(assay).revision, readings },
    })
    setResult(undefined)
    setMapping(undefined)
    setNotice('')
  }
  async function submit(action: 'preview' | 'save', event?: FormEvent) {
    event?.preventDefault()
    const batch=action==='save'?rows.filter(row=>local[row.assayId]):rows
    if(!batch.length||busy||mapping)return
    const reply = (await send({ action, rows:batch }, action === 'save')) as
      | BatchResult
      | undefined
    if(action==='save'&&!reply?.saved){
      failSave(local)
      setNotice('Falha na sincronização. Confira os erros ou a revisão. Leituras locais mantidas.')
    }
    if (!reply) return
    setResult(reply)
    if (reply.saved) {
      setLocal(current=>Object.fromEntries(Object.entries(current).filter(([id,value])=>
        !batch.some(row=>row.assayId===id&&local[id]===value))))
      setNotice(
        'Rascunho salvo. Confira os resultados abaixo e envie as fichas completas para revisão.',
      )
    } else if (action === 'preview')
      setNotice(
        'Prévia calculada. Confira os resultados e salve o rascunho para liberar o envio para revisão.',
      )
  }
  const [commonDate,setDate]=useState('')
  const [commonBatch,setBatch]=useState('')
  function applyCommon(){
    const updates:LocalReadings={}
    let affected=0
    for(const {assay} of displayedColumns){
      const {revision,readings}=current(assay)
      const details={...readings.details}
      let changed=false
      for(const field of fields){
        const f=field.key
        if(!applicable(assay,f)||!readings.cells[f]?.trim()||details[f]?.origin==='FIELD'||readings.cells[f]==='Não realizado')continue
        const detail=details[f]??{date:'',unit:field.unit,method:field.method??'',origin:'BENCH' as const}
        if((!commonDate||detail.date)&&(!commonBatch||detail.batchCode))continue
        details[f]={...detail,date:detail.date||commonDate,batchCode:detail.batchCode||commonBatch||undefined}
        affected++
        changed=true
      }
      if(changed)updates[assay.id]={revision,readings:{...readings,details}}
    }
    if(!affected){setNotice('Nenhuma leitura compatível com campos vazios.');return}
    if(!window.confirm('Completar os dados de '+affected+' leituras em '+Object.keys(updates).length+' amostras? Dados individuais e medições de campo serão mantidos.'))return
    setLocal(old=>({...old,...updates}))
    setResult(undefined)
    setNotice('Dados comuns aplicados. Confira as exceções individuais.')
  }
  const changed=rows.filter(row=>local[row.assayId])
  const stale=changed.some(row=>columns.find(c=>c.assay.id===row.assayId)?.assay.revision!==row.revision)
  useEffect(()=>{
    if(!editable||columns.some(({assay})=>assay.records[0]?.stage==="APPROVED")||busy||stale||mapping||!changed.length||failedSave===local)return
    const timer=setTimeout(()=>void submit('save'),1600)
    return ()=>clearTimeout(timer)
  },[editable,busy,stale,mapping,local,failedSave,pasteOrder])
  function preparePaste() {
    if (paste && grade.pasteOrder !== pasteOrder) {
      setNotice(
        'A ordem das amostras mudou. Cole novamente os valores na ordem exibida.',
      )
      return
    }
    let values:string[][]
    try{
      values=mapWorksheet(paste,fields,displayedColumns.map(c=>c.sample.identification))
    }catch(e){
      setNotice((e as Error).message)
      return
    }
    setNotice('')
    if (
      fields.some((field, i) =>
        displayedColumns.some(
          ({ assay }, j) =>
            !applicable(assay, field.key) && values[i][j].trim(),
        ),
      )
    ) {
      setNotice('Deixe vazias as células fora da seleção de cada amostra.')
      return
    }
    const mapped = rows.map((row, index) => ({
      ...row,
      readings: {
        ...row.readings,
        cells: Object.fromEntries(
          fields.flatMap((field, i) =>
            applicable(displayedColumns[index].assay, field.key)
              ? [[field.key, values[i][index]]]
              : [],
          ),
        ),
        ...(panel && {
          details: Object.fromEntries(
            fields
              .filter((field) =>
                applicable(displayedColumns[index].assay, field.key),
              )
              .map((field) => [
                field.key,
                {
                  method: field.method ?? '',
                  unit: field.unit,
                  date: '',
                  origin: 'WORKSHEET' as const,
                },
              ]),
          ),
        }),
      },
    }))
    setResult(undefined)
    setMapping(mapped)
    void send({ action: 'preview', rows: mapped }, false).then((reply) =>
      setResult(reply as BatchResult | undefined),
    )
  }
  return (
    <section className="bench-open-sheet">
      <h3 ref={heading} tabIndex={-1}>
        OS {orderNumber} · {method.definition.name} v{method.version}
      </h3>
      <p>
        {method.definition.reference} · {method.definition.criteria}
      </p>
      {columns.map(
        ({ sample }) =>
          sample.inspectionReason && (
            <p key={sample.id}>
              {sample.identification} · {sample.inspectionReason}
            </p>
          ),
      )}
      {!reviewing && (
        <form onSubmit={(event) => void submit('save', event)}>
          <h4>Leituras de bancada</h4>
          {panel&&editable&&<details className="flow-callout"><summary>Dados comuns às leituras visíveis</summary>
            <div className="order-row-actions">
              <label>Data do ensaio<input type="date" value={commonDate} onChange={e=>setDate(e.target.value)}/></label>
              <label>Lote analítico<input maxLength={80} value={commonBatch} onChange={e=>setBatch(e.target.value.trimStart())}/></label>
              <button type="button" className="button" disabled={busy||!!mapping||!(commonDate||commonBatch)} onClick={applyCommon}>Preencher campos vazios</button>
            </div>
            <small>Aplica-se apenas às leituras já preenchidas. Os dados de campo e as exceções individuais são preservados.</small>
          </details>}
          <p role="status">{stale?'Conflito de revisão. Copie os dados antes de usar as revisões salvas.':changed.length?(busy?'Sincronizando…':failedSave===local?'Falha ao salvar':'Alterações pendentes'):result?.saved?'Salvo no laboratório':''}</p>
          <p role="status">{columns.filter(({assay})=>{
            const saved=assay.records[0]?.snapshot
            return saved&&!saved.missing.length&&!Object.keys(saved.errors).length&&saved.results.some(row=>row.display!==null)
          }).length} de {columns.length} amostras com resultado completo salvo</p>
          {method.definition.kind === 'SOIL' &&
            displayedColumns.map(({ assay, sample }) => {
              const readings = current(assay).readings
              const inputs=inputsFor(method,assay.parameterKeys??[])
              const primary = sources.filter(
                (item) =>
                  item.sample.id === sample.id && item.assay.records.length &&
                  (!inputs.length || item.assay.records[0].stage==='APPROVED'&&inputs.every(v=>{
                    const original=item.assay.records[0].snapshot.original
                    const unit=original.details?.[v.primary]?.unit||item.method.fields.find(f=>f.key===v.primary)?.unit
                    const input=method.fields.find(f=>f.key===v.key)
                    return !!original.cells[v.primary]&&!!unit&&(unit===input?.unit||unit===input?.alternativeUnit)
                  })),
              )
              const pin = readings.soilSource
              const origin = primary.find(
                (item) => item.assay.id === pin?.assayId,
              )
              return (
                <div className="order-row-actions" key={assay.id}>
                  <strong>{sample.identification}</strong>
                  <label className="field">
                    Origem das entradas
                    <select
                      value={pin ? pin.assayId + ':' + pin.revision : ''}
                      disabled={!editable || busy}
                      onChange={(event) => {
                        const item = primary.find(
                          (row) =>
                            row.assay.id + ':' + row.assay.revision ===
                            event.target.value,
                        )
                        if (!item) {
                          update(assay.id, {
                            ...readings,
                            soilSource: undefined,
                          })
                          return
                        }
                        const input = item.assay.records[0].snapshot.original
                        const cells = Object.fromEntries(
                          [
                            'soil-2',
                            'soil-3',
                            'soil-9',
                            'soil-35',
                            'soil-6',
                            'soil-5',
                          ].flatMap((key, index) => {
                            const value = input.cells[key]
                            const unit =
                              input.details?.[key]?.unit ||
                              item.method.fields.find(
                                (field) => field.key === key,
                              )?.unit
                            return applicable(assay,'soil'+index) && value &&
                              unit &&
                              /^([<>≤≥])?\s*\d+(?:[.,]\d+)?$/.test(value)
                              ? [['soil' + index, value + ' ' + unit]]
                              : []
                          }),
                        )
                        update(assay.id, {
                          ...readings,
                          cells,
                          soilSource: {
                            assayId: item.assay.id,
                            revision: item.assay.revision,
                          },
                        })
                      }}
                    >
                      <option value="">{needsSource(assay)?'Selecione a ficha primária aprovada':'Preenchimento manual'}</option>
                      {pin && origin?.assay.revision !== pin.revision && (
                        <option
                          value={pin.assayId + ':' + pin.revision}
                          disabled
                        >
                          Origem desatualizada
                        </option>
                      )}
                      {primary.map((item) => (
                        <option
                          key={item.assay.id}
                          value={item.assay.id + ':' + item.assay.revision}
                        >
                          {item.method.definition.name} v{item.method.version} · {item.method.definition.reference} · revisão{' '}
                          {item.assay.revision}
                          {' · '}
                          {stages[item.assay.records[0].stage]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {needsSource(assay)&&!primary.length&&<p role="alert">Aprove a ficha primária de {sample.identification} com as entradas compatíveis · {fields.filter(f=>applicable(assay,f.key)).map(f=>f.label+' ('+f.unit+')').join(', ')}</p>}
                  {pin && origin?.assay.revision !== pin.revision && (
                    <p role="status">
                      A revisão de origem mudou. Selecione a ficha novamente e
                      recalcule.
                    </p>
                  )}
                </div>
              )
            })}
          {columns.length > 1 && (
            <details>
              <summary>Escolher colunas da grade</summary>
              <div className="order-row-actions">
                {columns.map(({ assay, sample }) => {
                  const visible = !grade.excluded.includes(assay.id)
                  return (
                    <label key={assay.id}>
                      <input
                        type="checkbox"
                        checked={visible}
                        disabled={
                          busy || (visible && visibleColumns.length === 1)
                        }
                        onChange={() => {
                          updateGrade({
                            excluded: visible
                              ? [...grade.excluded, assay.id]
                              : grade.excluded.filter((id) => id !== assay.id),
                          })
                          setMapping(undefined)
                        }}
                      />
                      {sample.identification}
                    </label>
                  )
                })}
              </div>
            </details>
          )}
          {displayedColumns.length > 1 && (
            <button
              className="button small"
              type="button"
              disabled={busy}
              onClick={() => {
                updateGrade({ reverse: !reverse })
                setMapping(undefined)
              }}
            >
              Inverter ordem das colunas
            </button>
          )}
          <div
            className={
              displayedColumns.length === 1
                ? 'table-wrap bench-grid bench-grid-single'
                : 'table-wrap bench-grid'
            }
          >
            {document.fullscreenEnabled && <button type="button" className="button small grid-expand"
              onClick={async event=>{
                const grid = event.currentTarget.parentElement
                try {
                  if (document.fullscreenElement === grid) await document.exitFullscreen()
                  else await grid?.requestFullscreen()
                } catch {
                  window.alert('O navegador não permitiu alterar a tela cheia. Suas leituras foram mantidas.')
                }
              }}>
              <span>Expandir grade</span><span>Sair da tela cheia</span>
            </button>}
            <table>
              <thead>
                <tr>
                  <th>Leitura</th>
                  {displayedColumns.map(({ sample }) => (
                    <th scope="col" key={sample.id}>
                      {sample.identification}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {displayedColumns.some(({assay})=>assay.package?.definition.items.some(i=>i.parameters.some(p=>p.criterion?.operator==='Máximo por ambiente')))&&
                  <tr><th>Ambiente do fósforo total</th>{displayedColumns.map(({assay})=><td key={assay.id}>
                    {assay.package?.definition.items.some(i=>i.methodId===assay.methodId&&i.parameters.some(p=>p.criterion?.operator==='Máximo por ambiente'))&&
                    <select disabled={busy||!editable} value={current(assay).readings.environment??''} onChange={e=>update(assay.id,{...current(assay).readings,environment:e.target.value as BenchReadings['environment']||undefined})}>
                      <option value="">A confirmar</option><option value="lentic">Lêntico</option><option value="intermediate">Intermediário (2 a 40 dias) ou tributário direto de lêntico</option><option value="lotic">Lótico ou tributário de intermediário</option>
                    </select>}</td>)}</tr>}
                {fields.map((field) => (
                  <tr key={field.key}>
                    <th scope="row">
                      {field.label}
                      {field.method&&<small className="cell-sub">{field.method} · v{method.version}</small>}
                      {field.unit ? ' · ' + field.unit : ''}
                      {field.alternativeUnit && (
                        <small className="cell-sub">
                          Pode informar {field.alternativeUnit} após o valor
                        </small>
                      )}
                    </th>
                    {displayedColumns.map(({ assay, sample }) => {
                      const error = result?.rows.find(
                        (item) => item.assayId === assay.id,
                      )?.calculation.errors[field.key]
                      const { readings } = current(assay)
                      if (!applicable(assay, field.key))
                        return <td key={assay.id}>Fora da seleção</td>
                      const plannedCode=assay.package?.definition.items.find(i=>i.methodId===assay.methodId)?.parameters.find(p=>p.key===field.key)?.analyticalMethod
                      const options=plannedCode?alternatives.filter(m=>m.id!==method.id&&outputs(m).some(f=>f.method&&compatibleProcedure(field,f))):[]
                      const detail: BenchResultDetail = readings.details?.[
                        field.key
                      ] ?? {
                        method: field.method ?? '',
                        unit: field.unit,
                        date: '',
                        origin: 'BENCH',
                      }
                      const changeDetail = (
                        patch: Partial<BenchResultDetail>,
                      ) =>
                        update(assay.id, {
                          ...readings,
                          details: {
                            ...readings.details,
                            [field.key]: { ...detail, ...patch },
                          },
                        })
                      const fieldReadings =
                        sample.fieldReadings?.filter(
                          (row) => row.key === field.key,
                        ) ?? []
                      return (
                        <td key={assay.id}>
                          {auxiliary(assay,field.key)&&<small className="cell-sub">Entrada auxiliar · fora do laudo</small>}
                          {method.definition.kind==='SOIL'&&<small className="cell-sub">Entrada do cálculo</small>}
                          <input
                            data-bench-reading
                            onKeyDown={event => {
                              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                              event.preventDefault()
                              const cell = event.currentTarget
                              const cells = Array.from(cell.closest('table')!.querySelectorAll<HTMLInputElement>('input[data-bench-reading]:enabled'))
                              const next = cells[cells.indexOf(cell) + (event.shiftKey ? -1 : 1)]
                              next?.focus()
                              next?.select()
                            }}
                            aria-label={field.label + ' · ' + sample.identification}
                            placeholder={
                              field.expression === 'PRESENCE' ||
                              (!field.expression &&
                                field.group === 'BACTERIOLOGICAL')
                                ? 'Ex.: Ausente'
                                : undefined
                            }
                            disabled={
                              !editable || busy || Boolean(readings.soilSource) || !!needsSource(assay)
                            }
                            aria-invalid={Boolean(error)}
                            value={readings.cells[field.key] ?? ''}
                            onChange={(e) =>
                              update(assay.id, {
                                ...readings,
                                cells: {
                                  ...readings.cells,
                                  [field.key]: e.target.value,
                                },
                              })
                            }
                          />
                          {panel && (
                            <details open={error ? true : undefined}>
                              <summary>Dados do resultado</summary>
                              {field.group === 'BACTERIOLOGICAL' &&
                                (!field.expression ||
                                  field.expression === 'PRESENCE') && (
                                  <small>
                                    Para Ausente ou Presente, informe a data e o
                                    método. Preencha a unidade se o método a
                                    exigir.
                                  </small>
                                )}
                              {fieldReadings.map((row) => (
                                <div key={row.id} className="order-row-actions">
                                  <span>
                                    Campo · {row.value} {row.unit} · {row.date}
                                  </span>
                                  <button
                                    type="button"
                                    className="button small"
                                    disabled={!editable || busy}
                                    onClick={() =>
                                      update(assay.id, {
                                        ...readings,
                                        cells: {
                                          ...readings.cells,
                                          [field.key]: row.value,
                                        },
                                        details: {
                                          ...readings.details,
                                          [field.key]: {
                                            ...detail,
                                            origin: 'FIELD',
                                            sourceId: row.id,
                                            date: row.date,
                                            unit: row.unit,
                                          },
                                        },
                                      })
                                    }
                                  >
                                    Usar medição de campo
                                  </button>
                                </div>
                              ))}
                              <label className="field">Lote analítico<input disabled={!editable||busy} maxLength={80} value={detail.batchCode??''} onChange={e=>changeDetail({batchCode:e.target.value})}/></label>
                              <label className="field">Equipamento utilizado
                                <select disabled={!editable||busy} value={detail.deviceId??''} onChange={e=>changeDetail({deviceId:e.target.value||undefined})}>
                                  <option value="">Não informado</option>
                                  {devices.filter(d=>!d.parameters.length||d.parameters.some(p=>[field.key,field.label].includes(p.parameter))).map(d=><option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}
                                </select>
                              </label>
                              {detail.deviceId&&<small>Confira a aptidão antes do uso. Eventos recentes · {devices.find(d=>d.id===detail.deviceId)?.events.map(e=>e.kind+' '+e.occurredAt.slice(0,10)).join(', ')||'sem registro disponível'}</small>}
                              <label className="field">
                                Data do ensaio
                                <input
                                  type="date"
                                  disabled={!editable || busy}
                                  value={detail.date}
                                  onChange={(e) =>
                                    changeDetail({ date: e.target.value })
                                  }
                                />
                              </label>
                              {plannedCode?<><label className="field">Método analítico executado
                               <select disabled={!editable||busy} value={detail.executedMethodId??''} onChange={e=>{
                                const alternate=options.find(v=>v.id===e.target.value)
                                changeDetail({method:alternate?outputs(alternate).find(f=>f.key===field.key)!.method!:plannedCode,executedMethodId:alternate?.id,changeReason:undefined})
                               }}>
                                <option value="">{plannedCode} · v{method.version} · planejado</option>
                                {detail.executedMethodId&&!options.some(m=>m.id===detail.executedMethodId)&&<option value={detail.executedMethodId} disabled>{detail.method} · histórico</option>}
                                {options.map(m=><option value={m.id} key={m.id}>{analyticalLabel(m,field.key)}</option>)}
                               </select></label>
                               {detail.executedMethodId&&<label className="field">Motivo da alteração<input disabled={!editable||busy} maxLength={500} required value={detail.changeReason??''} onChange={e=>changeDetail({changeReason:e.target.value})}/></label>}
                              </>:<> {!field.method&&<small>Origem histórica sem método analítico explícito</small>}
                              <label className="field">
                                Método executado
                                <input
                                  maxLength={120}
                                  disabled={!editable || busy}
                                  value={detail.method}
                                  onChange={(e) =>
                                    changeDetail({ method: e.target.value })
                                  }
                                />
                              </label>
                              </>}
                              {method.definition.reportPanel ===
                              'SOIL_PRIMARY' ? (
                                <label className="field">
                                  Unidade de origem
                                  <select
                                    disabled={!editable || busy}
                                    value={detail.unit}
                                    onChange={(e) =>
                                      changeDetail({ unit: e.target.value })
                                    }
                                  >
                                    {[field.unit, field.alternativeUnit]
                                      .filter(
                                        (unit): unit is string =>
                                          unit !== undefined,
                                      )
                                      .map((unit) => (
                                        <option key={unit} value={unit}>
                                          {unit || 'Adimensional'}
                                        </option>
                                      ))}
                                  </select>
                                </label>
                              ) : (
                                <label className="field">
                                  Unidade
                                  <input
                                    maxLength={40}
                                    disabled={
                                      !editable ||
                                      busy ||
                                      method.definition.reportPanel === 'WATER'
                                    }
                                    value={detail.unit}
                                    onChange={(e) =>
                                      changeDetail({ unit: e.target.value })
                                    }
                                  />
                                </label>
                              )}
                              <label className="field">
                                Origem
                                <select
                                  disabled={!editable || busy}
                                  value={detail.origin}
                                  onChange={(e) =>
                                    changeDetail({
                                      origin: e.target
                                        .value as BenchResultDetail['origin'],
                                      sourceId: undefined,
                                    })
                                  }
                                >
                                  <option value="BENCH">Bancada</option>
                                  <option value="INSTRUMENT">
                                    Instrumento
                                  </option>
                                  {detail.origin === 'FIELD' && (
                                    <option value="FIELD">Campo</option>
                                  )}
                                  <option value="WORKSHEET">Planilha</option>
                                </select>
                              </label>
                              <p>
                                Referência:{' '}
                                {(assay.package
                                  ? [
                                      assay.package.definition.items
                                        .find(
                                          (item) =>
                                            item.familyId === method.familyId,
                                        )
                                        ?.parameters.find(
                                          (p) => p.key === field.key,
                                        )?.reference,
                                      assay.package.definition.source,
                                    ]
                                  : [
                                      field.reference,
                                      field.referenceA &&
                                        'Critério A: ' + field.referenceA,
                                      field.referenceB &&
                                        'Critério B: ' + field.referenceB,
                                    ]
                                )
                                  .filter(Boolean)
                                  .join(' · ') || 'Referência não configurada'}
                              </p>
                              {/^não realizado$/iu.test(
                                readings.cells[field.key]?.trim() ?? '',
                              ) && (
                                <label className="field">
                                  Motivo de não realização
                                  <input
                                    maxLength={500}
                                    disabled={!editable || busy}
                                    value={detail.reason ?? ''}
                                    onChange={(e) =>
                                      changeDetail({ reason: e.target.value })
                                    }
                                  />
                                </label>
                              )}
                            </details>
                          )}
                          {error && <small className="error">{error}</small>}
                        </td>
                      )
                    })}
                  </tr>
                ))}
                {!panel && (
                  <tr>
                    <th scope="row">Data da leitura</th>
                    {displayedColumns.map(({ assay, sample }) => (
                      <td key={assay.id}>
                        <input
                          type="date"
                          disabled={!editable || busy}
                          aria-label={'Data · ' + sample.identification}
                          value={current(assay).readings.date}
                          onChange={(e) =>
                            update(assay.id, {
                              ...current(assay).readings,
                              date: e.target.value,
                            })
                          }
                        />
                      </td>
                    ))}
                  </tr>
                )}
                <tr>
                  <th scope="row">Observações</th>
                  {displayedColumns.map(({ assay, sample }) => (
                    <td key={assay.id}>
                      <textarea
                        rows={2}
                        disabled={!editable || busy}
                        aria-label={'Observações · ' + sample.identification}
                        value={current(assay).readings.notes}
                        onChange={(e) =>
                          update(assay.id, {
                            ...current(assay).readings,
                            notes: e.target.value,
                          })
                        }
                      />
                    </td>
                  ))}
                </tr>
                {[...calculatedFields].map(([key, row]) => (
                  <tr key={'result-' + key}>
                    <th scope="row">
                      {row.label} {row.unit}
                      <small className="cell-sub">Resultado calculado</small>
                    </th>
                    {displayedColumns.map(({ assay }) => {
                      const value = calculationFor(assay)?.results.find(
                        (item) => item.key === key,
                      )
                      return <td key={assay.id}>{value?.display ?? '—'}</td>
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="order-row-actions">
            <button
              type="button"
              className="button"
              disabled={!editable || busy}
              onClick={() => void submit('preview')}
            >
              Calcular prévia
            </button>
            <button className="button primary" disabled={!editable || busy}>
              Salvar rascunho
            </button>
            <button
              type="button"
              className="button"
              disabled={busy || !Object.keys(local).length}
              onClick={() => {
                if(!window.confirm('Descartar alterações locais e voltar às revisões salvas?'))return
                clearLocal()
                setResult(undefined)
                setMapping(undefined)
              }}
            >
              Usar revisões salvas
            </button>
          </div>
        </form>
      )}
      {editable && columns.length > 1 && (
        <SubmitBenchBatch columns={displayedColumns} busy={busy || !!mapping}
          unsaved={id => !!local[id]} submit={submitSelected} />
      )}
      {editable && !rows.some((row) => row.readings.soilSource)&&!displayedColumns.some(({assay})=>needsSource(assay)) && (
        <details>
          <summary>Importar leituras da planilha</summary>
          <p>Inclua as colunas Parâmetro e Unidade, seguidas dos códigos das amostras. A ordem pode variar.</p>
          <button className="button" onClick={async()=>{
            const lines=[['Parâmetro','Unidade',...displayedColumns.map(c=>c.sample.identification)],
              ...fields.map(f=>[f.label,f.unit,...rows.map(row=>row.readings.cells[f.key]||'')])]
            try{await navigator.clipboard.writeText(lines.map(line=>line.join('\t')).join('\n'));setNotice('Tabela copiada. Cole na planilha para editar.')}
            catch{setNotice('Não foi possível copiar. Verifique a permissão do navegador.')}
          }}>Copiar modelo com leituras atuais</button>
          {panel && (
            <p>
              A colagem substitui os valores e define a origem como planilha.
              Confira método, unidade e data em Dados do resultado.
            </p>
          )}
          <label className="field">
            Valores separados por tabulação
            <textarea
              rows={3}
              value={paste}
              onChange={(event) => {
                updateGrade({ paste: event.target.value, pasteOrder })
                setMapping(undefined)
              }}
            />
          </label>
          <button className="button" disabled={busy} onClick={preparePaste}>
            Conferir colagem
          </button>
          {mapping && (
            <>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Campo</th>
                      {mapping.map((row) => (
                        <th key={row.assayId}>
                          {
                            columns.find(
                              (item) => item.assay.id === row.assayId,
                            )?.sample.identification
                          }
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {fields.map((field) => (
                      <tr key={field.key}>
                        <th>{field.label}</th>
                        {mapping.map((row) => (
                          <td key={row.assayId}>
                            {row.readings.cells[field.key]}{' '}
                            {
                              result?.rows.find(
                                (item) => item.assayId === row.assayId,
                              )?.calculation.errors[field.key]
                            }
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                className="button"
                disabled={
                  busy ||
                  !result ||
                  result.rows.some(
                    (row) => Object.keys(row.calculation.errors).length,
                  )
                }
                onClick={() => {
                  if(!window.confirm('Substituir as leituras da grade pelos valores conferidos? Células vazias também substituirão os dados.'))return
                  setResult(undefined)
                  setLocal({
                    ...local,
                    ...Object.fromEntries(
                      mapping.map((row) => [
                        row.assayId,
                        { revision: row.revision, readings: row.readings },
                      ]),
                    ),
                  })
                  setMapping(undefined)
                }}
              >
                Usar valores mapeados
              </button>
            </>
          )}
        </details>
      )}
      {notice && <p role="status">{notice}</p>}
      {displayedColumns.map(({ assay, sample }) => {
        const record = assay.records[0]
        const calculation = reviewing ? record?.snapshot : calculationFor(assay)
        const review = (decision: ReviewDecision) =>
          onReview(assay, sample, decision)
        return (
          <section key={assay.id}>
            <h4>
              {sample.identification} · {method.definition.name} · v{method.version} ·{' '}
              {record ? stages[record.stage] : 'Aguardando preenchimento'}
            </h4>
            {assay.stockMovements?.map((m,i)=><p key={i}>{m.lot.item.name} · lote {m.lot.code} · {m.quantity} {m.lot.item.unit} · {m.actorName} · revisão {m.assayRevision}</p>)}
            {canReview&&editable&&record&&!local[assay.id]&&!busy&&['DRAFT','RETURNED'].includes(record.stage)&&
              <AssayConsumption lab={lab} assay={assay} reload={reload}/>}
            {record?.snapshot.original.soilSource && (
              <p>
                Origem dos indicadores · {sources.find(s=>s.assay.id===record.snapshot.original.soilSource?.assayId)?.method.definition.name} · amostra{' '}
                {sample.identification} · revisão{' '}
                {record.snapshot.original.soilSource.revision}.
              </p>
            )}
            {!reviewing && calculation?.missing.length && !local[assay.id] ? (
              <p>
                Complete{' '}
                {calculation.missing
                  .map(
                    (key) =>
                      method.fields.find((field) => field.key === key)?.label ??
                      (key === 'date' ? 'a data da leitura' : key),
                  )
                  .join(', ')}{' '}
                antes de enviar.
              </p>
            ) : null}
            {!reviewing&&(!record||record.snapshot.missing.length>0||Object.keys(record.snapshot.errors).length>0||
              !record.snapshot.results.some(row=>row.display!==null))&&<p role="status">Amostra com preenchimento pendente.</p>}
            {calculation && (
              <div className={reviewing ? 'bench-review-content' : undefined}>
                {reviewing && (
                  <section>
                    <h4>Leituras enviadas · revisão {record?.revision}</h4>
                    <ul>
                      {method.fields.filter(f=>applicable(assay,f.key)).map((field) => (
                        <li key={field.key}>
                          {field.label} {field.unit}{auxiliary(assay,field.key)?' · Apenas entrada auxiliar':''} ·{' '}
                          {calculation.original.cells[field.key] || '—'}
                        </li>
                      ))}
                    </ul>
                    {calculation.original.date && (
                      <p>Data da leitura · {calculation.original.date}</p>
                    )}
                    {calculation.original.notes && (
                      <p>{calculation.original.notes}</p>
                    )}
                  </section>
                )}
                <section>
                  <h4>Resultados e alertas</h4>
                  {reviewing&&record&&<p>Revisão {record.revision} · {new Date(record.recordedAt).toLocaleString('pt-BR')}
                    {record.actorId&&<> · Responsável {record.actorId}</>}{record.note&&<> · {record.note}</>}</p>}
                  <BenchMemory data={calculation} />
                </section>
              </div>
            )}
            {!reviewing &&
              record &&
              ['DRAFT', 'RETURNED'].includes(record.stage) && (
                <button
                  className="button primary"
                  disabled={
                    busy ||
                    !!submissionIssue(assay, Boolean(local[assay.id]))
                  }
                  onClick={() => void review('submit')}
                >
                  Enviar para revisão
                </button>
              )}
            {reviewing && record?.stage === 'IN_REVIEW' && canReview && (
              <div className="order-row-actions">
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() => void review('approve')}
                >
                  Aprovar resultados da ficha
                </button>
                <label className="field">
                  Comentário técnico (obrigatório para devolver)
                  <input maxLength={2000}
                    value={notes[assay.id] ?? ''}
                    onChange={(e) =>
                      setNotes({ ...notes, [assay.id]: e.target.value })
                    }
                  />
                </label>
                <button
                  className="button"
                  disabled={busy || !notes[assay.id]?.trim()}
                  onClick={() => void review('return')}
                >
                  Devolver com motivo
                </button>
              </div>
            )}
            {assay.records.length > 0 && (
              <details>
                <summary>Histórico de revisão</summary>
                {assay.records.map((item) => (
                  <details key={item.revision}>
                    <summary>
                      Revisão {item.revision} · {stages[item.stage]} ·{' '}
                      {new Date(item.recordedAt).toLocaleString('pt-BR')}
                    </summary>
                    <p>
                      {item.actorId} {item.note}
                    </p>
                    <BenchMemory data={item.snapshot} />
                  </details>
                ))}
              </details>
            )}
          </section>
        )
      })}
    </section>
  )
}
