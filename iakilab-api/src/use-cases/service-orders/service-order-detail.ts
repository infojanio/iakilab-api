import { approvedCalculation } from '../reports/approved-calculation.js'
import { serviceOrderGuide } from './service-order-guide.js'
import { orderDraftSource, reportSampleKind } from '../reports/order-draft-source.js'
import type { ServiceOrderRepository } from '../../repositories/prisma/Iprisma/service-order-repository.js'
import { requireRecord } from '../laboratory/scope.js'
import { collectedForServiceOrder, serviceOrderNextStep } from './service-order-next-step.js'

export async function serviceOrderDetail(
  repository: Pick<ServiceOrderRepository, 'order'>,
  laboratoryId: string,
  id: string,
) {
  const order = requireRecord(await repository.order(laboratoryId, id))
  const active = order.samples.filter((sample) => sample.active)
  const soilAnalysisEnabled = laboratoryId === process.env.SOIL_ANALYSIS_PILOT_LAB_ID
  const benchStatus=new Map(active.filter(sample=>sample.benchAssays?.length &&
    (sample.inspectionDecision==='ACCEPTED'||sample.inspectionDecision==='ACCEPTED_WITH_RESERVATION'))
    .map(sample=>{
      const pending=sample.benchAssays!.find(assay=>assay.records[0]?.stage!=='APPROVED')
      return [sample.id,pending?(pending.records[0]?.stage??'UNSTARTED'):'APPROVED'] as const
    }))
  const soilStatus = new Map(active.filter(sample =>
    !sample.benchAssays?.length && reportSampleKind(sample.type) === 'SOIL' && collectedForServiceOrder(sample) &&
    (sample.inspectionDecision === 'ACCEPTED' || sample.inspectionDecision === 'ACCEPTED_WITH_RESERVATION') &&
    (soilAnalysisEnabled || sample.soilAnalyses?.[0]?.kind === 'SOIL'),
  ).map(sample => [sample.id, sample.soilAnalyses?.[0]?.stage ?? 'UNSTARTED'] as const))
  const analysisStatus=new Map([...soilStatus,...benchStatus])
  const pending = {
    ...(benchStatus.size>0&&{benchAnalysis:[...benchStatus].filter(([,stage])=>stage!=='APPROVED').map(([id])=>id)}),
    ...((soilAnalysisEnabled || soilStatus.size > 0) && {
      soilAnalysis: [...soilStatus].filter(([, stage]) => stage !== 'APPROVED').map(([sampleId]) => sampleId),
    }),
    reception: active
      .filter((sample) => collectedForServiceOrder(sample) && sample.inspectionDecision === null)
      .map((sample) => sample.id),
    analysis: active
      .filter(
        (sample) =>
          (sample.inspectionDecision === 'ACCEPTED' ||
            sample.inspectionDecision === 'ACCEPTED_WITH_RESERVATION') &&
          (analysisStatus.has(sample.id) ? analysisStatus.get(sample.id) !== 'APPROVED' : sample.analysisResult === null),
      )
      .map((sample) => sample.id),
    recollection: active
      .filter((sample) => sample.inspectionDecision === 'REJECTED' && !sample.recollectionResolvedAt)
      .map((sample) => sample.id),
    review: order.reports
      .filter((report) => report.stage === 'AWAITING_VALIDATION')
      .map((report) => report.id),
  }
  const { collectionStops, ...detail } = order
  const fieldRoutes = order.samples.flatMap(sample=>sample.collectionBottles.map(bottle=>bottle.stop.route))
  const routeProgress = ({stops,boxReceipt,...route}: (typeof fieldRoutes)[number]) => ({...route,boxReceived: Boolean(boxReceipt),executionPending:stops.length>0})
  const collectionRoutes = [...new Map([...collectionStops.map(row=>row.route),...fieldRoutes]
    .map(route=>[route.id,route])).values()].sort((a,b)=>a.plannedDate.getTime()-b.plannedDate.getTime())
    .map(routeProgress)
  return {
    ...detail,
    collectionRoutes,
    soilAnalysisEnabled,
    samples: order.samples.map(({collectionBottles,collectionStops:sampleStops,soilAnalyses,benchAssays,...sample})=>{
      const bottle = collectionBottles.find(row => row.collected)
        ?? collectionBottles.find(row => row.stop.outcome === null)
        ?? collectionBottles[0]
      const stop = bottle?.stop
        ?? sampleStops.find(row => row.outcome === 'COLLECTED' || row.outcome === 'PARTIAL')
        ?? sampleStops.find(row => row.outcome === null)
        ?? sampleStops[0]
      return {...sample,benchAssays:benchAssays?.map(({method,...assay})=>({
        ...assay,kind:(method?.definition as {kind?:string}|undefined)?.kind,
      })),soilAnalysis:soilStatus.get(sample.id)&&{
        stage:soilStatus.get(sample.id),version:soilAnalyses?.[0]?.version,revision:soilAnalyses?.[0]?.revision,
      },approvedCalculation:approvedCalculation(soilAnalyses?.[0]),collectionOrigin:stop&&{...stop,route:routeProgress(stop.route)}}
    }),
    reports: order.reports.map(({ versions, draftData, events, ...report }) => ({
      ...report, sampleIds: orderDraftSource(draftData)?.sampleIds,
      returned: report.stage === 'DRAFT' && events?.[0]?.action === 'RETURNED',
      returnReason: report.stage === 'DRAFT' && events?.[0]?.action === 'RETURNED' ? events[0].reason : undefined,
      signatureVerified: versions[0]?.signatureStatus === 'VERIFIED',
    })),
    pending,
    guide: serviceOrderGuide(order, analysisStatus),
    nextStep: serviceOrderNextStep(order),
  }
}
