import type { ServiceOrderDetail } from '../../repositories/prisma/Iprisma/service-order-repository.js'
import { orderDraftSource, reportSampleKind } from '../reports/order-draft-source.js'
import { collectedForServiceOrder } from './service-order-next-step.js'

type Action = {
 kind: 'ADD' | 'PLAN' | 'DISPATCH' | 'FIELD' | 'BOX' | 'RESCHEDULE' | 'INSPECT' | 'RECOLLECT' | 'START' | 'RESULT' |
 'BENCH_ANALYSIS' | 'SOIL_ANALYSIS' | 'VISIT' | 'CREATE_REPORT' | 'DRAFT' | 'RETURNED' | 'REVIEW' | 'ISSUE' | 'OPEN_REPORT' | 'CHECK_REPORT' | 'NONE'
 sampleId?: string
 routeId?: string
 stopId?: string
 reportId?: string
 detail?: string
}
const action = (kind: Action['kind'], detail?: string, target: Omit<Action, 'kind' | 'detail'> = {}): Action =>
 ({ kind, detail, ...target })

function reportAction(report: ServiceOrderDetail['reports'][number]): Action {
 const target = { reportId: report.id }
 if (report.stage === 'ISSUED') return action('OPEN_REPORT',
  report.identification + (report.versions[0]?.signatureStatus === 'VERIFIED' ? '' : ' · assinatura não verificada'), target)
 if (report.stage === 'VALIDATED') return action('ISSUE', report.identification, target)
 if (report.stage === 'AWAITING_VALIDATION') return action('REVIEW', report.identification, target)
 if (report.events?.[0]?.action === 'RETURNED') return action('RETURNED', report.identification, target)
 return action('DRAFT', report.identification, target)
}

export function serviceOrderGuide(order: ServiceOrderDetail, soilStatus = new Map<string, string>()) {
 const own = order.sampleOrigin === 'OWN_COLLECTION'
 const active = order.samples.filter(sample => sample.active)
 const reportIds = new Map<string, typeof order.reports[number]>()
 const unknown = order.reports.find(report => !orderDraftSource(report.draftData)?.sampleIds.length)
 for (const report of order.reports) {
  for (const id of orderDraftSource(report.draftData)?.sampleIds ?? []) {
   const current = reportIds.get(id)
   if (!current || current.stage !== 'ISSUED') reportIds.set(id, report)
  }
 }
 const rows = active.map(sample => {
  const ownStops = [...sample.collectionBottles.map(row => row.stop), ...sample.collectionStops]
  const pending = ownStops.find(stop => stop.outcome === null)
  const collectedStop = sample.collectionBottles.find(row => row.collected)?.stop
  const target = { sampleId: sample.id }
  let next: Action
  if (own && !collectedForServiceOrder(sample) && pending) {
   next = action(pending.route.dispatchedAt ? 'FIELD' : 'DISPATCH', pending.location,
    { ...target, routeId: pending.route.id, stopId: pending.id })
  } else if (own && !collectedForServiceOrder(sample) && ownStops.some(stop => stop.outcome === 'NOT_COLLECTED' || stop.outcome === 'PARTIAL')) {
   const attempt = ownStops.find(stop => stop.outcome === 'NOT_COLLECTED' || stop.outcome === 'PARTIAL')!
   next = action('RESCHEDULE', attempt.location, { ...target, routeId: attempt.route.id, stopId: attempt.id })
  } else if (own && !ownStops.length && !sample.inspectionDecision && !order.visitCompletedAt) next = action('PLAN', sample.identification, target)
  else if (!collectedForServiceOrder(sample)) next = action(own ? 'PLAN' : 'NONE', sample.identification, target)
  else if (own && collectedStop && !collectedStop.route.boxReceipt && !sample.inspectionDecision)
   next = action('BOX', collectedStop.location, { ...target, routeId: collectedStop.route.id })
  else if (!sample.inspectionDecision) next = action('INSPECT', sample.identification, target)
  else if (sample.inspectionDecision === 'REJECTED')
   next = action(sample.recollectionResolvedAt ? 'NONE' : 'RECOLLECT', sample.identification, target)
  else if (soilStatus.has(sample.id) && soilStatus.get(sample.id) !== 'APPROVED')
   next = action(sample.benchAssays?.length ? 'BENCH_ANALYSIS' : 'SOIL_ANALYSIS', soilStatus.get(sample.id), target)
  else if (!sample.analysisResult && soilStatus.get(sample.id) !== 'APPROVED') next = action(sample.analysisStartedAt ? 'RESULT' : 'START', sample.identification, target)
  else {
   const report = reportIds.get(sample.id)
   next = report ? { ...reportAction(report), ...target } : unknown
    ? action('CHECK_REPORT', unknown.identification, { ...target, reportId: unknown.id })
    : reportSampleKind(sample.type) ? action('CREATE_REPORT', sample.identification, target) : action('NONE', 'Matriz sem modelo de laudo', target)
  }
  return { sampleId: sample.id, next }
 })
 const stops = [...new Map([
  ...order.collectionStops, ...active.flatMap(sample => [...sample.collectionBottles.map(row => row.stop), ...sample.collectionStops]),
 ].map(stop => [stop.id, stop])).values()].sort((a,b) =>
  a.route.plannedDate.getTime()-b.route.plannedDate.getTime() || a.location.localeCompare(b.location,'pt-BR'))
 const pendingStop = own ? stops.find(stop => stop.outcome === null) : undefined
 const routeAction = pendingStop && action(pendingStop.route.dispatchedAt ? 'FIELD' : 'DISPATCH',
  [pendingStop.location, pendingStop.route.name].filter(Boolean).join(' · '), { routeId: pendingStop.route.id, stopId: pendingStop.id })
 const first = (...kinds: Action['kind'][]) => rows.find(row => kinds.includes(row.next.kind))?.next
 const next = routeAction || (!active.length ? action('ADD') : undefined)
  || first('BOX', 'INSPECT', 'RECOLLECT') || first('PLAN', 'RESCHEDULE') || first('BENCH_ANALYSIS', 'SOIL_ANALYSIS', 'START', 'RESULT')
  || (order.sampleOrigin !== 'EXTERNAL_DELIVERY' && !order.visitCompletedAt ? action('VISIT') : undefined)
  || first('CREATE_REPORT')
  || order.reports.map(reportAction).find(report => report.kind !== 'OPEN_REPORT')
  || first('CHECK_REPORT', 'OPEN_REPORT') || order.reports.map(reportAction)[0] || action('NONE')
 return { next, samples: rows, progress: {
  registered: active.length, collected: active.filter(collectedForServiceOrder).length,
  inspected: active.filter(sample => Boolean(sample.inspectionDecision)).length,
  analyzed: active.filter(sample => (soilStatus.has(sample.id) ? soilStatus.get(sample.id) === 'APPROVED' : Boolean(sample.analysisResult))).length,
  issued: order.reports.filter(report => report.stage === 'ISSUED').length,
 } }
}
