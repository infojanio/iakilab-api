import { orderDraftSource, reportSampleKind } from '../reports/order-draft-source.js'
import type { ServiceOrderWorkflow } from '../../repositories/prisma/Iprisma/service-order-repository.js'

export function collectedForServiceOrder(sample: Pick<ServiceOrderWorkflow['samples'][number], 'collectedAt' | 'collectionStops'>) {
  return sample.collectedAt !== null && (!sample.collectionStops?.length ||
    sample.collectionStops.some(stop => stop.outcome === 'COLLECTED' || stop.outcome === 'PARTIAL'))
}

export function serviceOrderNextStep(order: ServiceOrderWorkflow) {
  if (order.operationalClosedAt) return 'COMPLETED'
  const active = order.samples.filter((sample) => sample.active)
  const samples = active.filter(collectedForServiceOrder)
  if (active.some((sample) => !collectedForServiceOrder(sample) &&
    (sample.collectionBottles?.some(({ stop }) => stop.outcome === null) ||
      sample.collectionStops?.some(stop => stop.outcome === null)))) return 'COMPLETE_VISIT'
  if (!samples.length) return 'REGISTER_SAMPLES'
  if (!order.visitCompletedAt && order.sampleOrigin !== 'EXTERNAL_DELIVERY') return 'COMPLETE_VISIT'
  if (samples.some((sample) => sample.inspectionDecision === null)) return 'RECEIVE_SAMPLES'
  if (samples.some((sample) => sample.inspectionDecision === 'REJECTED' && !sample.recollectionResolvedAt)) return 'REVIEW_RECOLLECTION'
  if (samples.some((sample) => sample.inspectionDecision !== 'REJECTED' && sample.analysisResult === null)) return 'ANALYZE_SAMPLES'
  if (!order.reports.length) return 'LINK_REPORT'
  const sources = order.reports.map(report => orderDraftSource(report.draftData))
  const covered = new Set(sources.flatMap(source => source?.sampleIds ?? []))
  if (sources.every(source => source?.sampleIds.length) && samples.some(sample =>
    sample.id && sample.type && reportSampleKind(sample.type) && sample.analysisResult !== null &&
    sample.inspectionDecision !== 'REJECTED' && !covered.has(sample.id))) return 'LINK_REPORT'
  if (order.reports.some((report) => report.stage === 'DRAFT')) return 'PREPARE_REPORT'
  if (order.reports.some((report) => report.stage === 'AWAITING_VALIDATION')) return 'REVIEW_REPORT'
  if (order.reports.some((report) => report.stage !== 'ISSUED' ||
    report.versions[0]?.signatureStatus !== 'VERIFIED')) return 'ISSUE_REPORT'
  return 'COMPLETED'
}
