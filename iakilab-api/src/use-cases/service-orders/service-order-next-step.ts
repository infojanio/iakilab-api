import type { ServiceOrderWorkflow } from '../../repositories/prisma/Iprisma/service-order-repository.js'

export function serviceOrderNextStep(order: ServiceOrderWorkflow) {
  const samples = order.samples.filter((sample) => sample.active)
  if (!samples.length) return 'REGISTER_SAMPLES'
  if (!order.visitCompletedAt) return 'COMPLETE_VISIT'
  if (samples.some((sample) => sample.inspectionDecision === null)) return 'RECEIVE_SAMPLES'
  if (samples.some((sample) => sample.inspectionDecision === 'REJECTED' && !sample.recollectionResolvedAt)) return 'REVIEW_RECOLLECTION'
  if (samples.some((sample) => sample.inspectionDecision !== 'REJECTED' && sample.analysisResult === null)) return 'ANALYZE_SAMPLES'
  if (!order.reports.length) return 'LINK_REPORT'
  if (order.reports.some((report) => report.stage === 'DRAFT')) return 'PREPARE_REPORT'
  if (order.reports.some((report) => report.stage === 'AWAITING_VALIDATION')) return 'REVIEW_REPORT'
  if (order.reports.some((report) => report.stage !== 'ISSUED' ||
    report.versions[0]?.signatureStatus !== 'VERIFIED')) return 'ISSUE_REPORT'
  return 'COMPLETED'
}
