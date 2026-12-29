import type { Arrival, BoxReceipt } from './field-operations'
import type { InspectionDecision } from '../types/report'
import type { DocumentArchive } from '../types/document-archive'
import { request, requestReportPreview } from './api'
import type { SampleDTO } from '../types/report'

export const sampleOriginLabels = {
 OWN_COLLECTION: 'Coleta própria',
 EXTERNAL_DELIVERY: 'Entregue pelo cliente',
}
export type SampleOrigin = keyof typeof sampleOriginLabels
export type ServiceOrderInput = {
 clientId?: string
 internalUnit?: string
 contractedPackageId?:string
 requestedService: string
 sampleOrigin: SampleOrigin
 deliveryDueDate?: string
}
export type ServiceOrder = {
 id: string
 number: string
 createdAt?: string
 collectionPlanConfirmedAt?: string | null
 collectionDocumentsPrintedAt?: string | null
 operationalClosedAt?: string | null
 visitCompletedAt: string | null
 clientId?: string | null
 internalUnit?: string | null
 requestedService?: string | null
 sampleOrigin?: SampleOrigin | null
 deliveryDueDate?: string | null
}
export type OrderReport = {
 id: string
 identification: string
 stage: 'DRAFT' | 'AWAITING_VALIDATION' | 'VALIDATED' | 'ISSUED'
 signatureVerified: boolean
 kind?: 'WATER' | 'SOIL' | 'PDF_UPLOAD'
 sampleIds?: string[]
 returned?: boolean
 returnReason?: string | null
}
export type OrderNextStep = 'REGISTER_SAMPLES' | 'COMPLETE_VISIT' | 'RECEIVE_SAMPLES'
 | 'REVIEW_RECOLLECTION' | 'ANALYZE_SAMPLES' | 'LINK_REPORT' | 'PREPARE_REPORT'
 | 'REVIEW_REPORT' | 'ISSUE_REPORT' | 'COMPLETED'
export type ServiceOrderSummary = ServiceOrder & {
 client: { id: string; name: string } | null
 nextStep: OrderNextStep
}
export type WorkQueue = 'reception' | 'analysis' | 'recollection' | 'review'
export type OrderCollectionRoute = {
 id: string; plannedDate: string; collector: string; name?: string | null; dispatchedAt?: string | null
 boxReceived?: boolean
 executionPending?: boolean
}
export type OrderCalculation = {
 kind: 'PIGMENTS'|'SOIL'; version: number; method: string
 rows: { id: string; parameter: string; unit: string; result: string }[]
}
export type OrderSample = Omit<SampleDTO,'collectedAt' | 'collectionOrigin'> & {
 collectedAt: string | null
 approvedCalculation?: OrderCalculation
 benchAssays?:{id:string;kind?:'DIRECT'|'SOIL'|'PIGMENTS';records:{stage:string}[]}[]
 soilAnalysis?: { stage: 'UNSTARTED' | 'DRAFT' | 'IN_REVIEW' | 'RETURNED' | 'APPROVED'; version?: number; revision?: number }
 collectionOrigin?: {locality:string|null;location:string;outcome?:'COLLECTED'|'PARTIAL'|'NOT_COLLECTED'|null;route:Pick<OrderCollectionRoute,'id' | 'name'>}
}

export type GuideAction = {
 kind: 'ADD'|'PLAN'|'DISPATCH'|'FIELD'|'BOX'|'RESCHEDULE'|'INSPECT'|'RECOLLECT'|'START'|'RESULT'|'BENCH_ANALYSIS'|'SOIL_ANALYSIS'|'VISIT'|'CREATE_REPORT'|
  'DRAFT'|'RETURNED'|'REVIEW'|'ISSUE'|'OPEN_REPORT'|'CHECK_REPORT'|'NONE'
 sampleId?: string; routeId?: string; stopId?: string; reportId?: string; detail?: string
}
export type ServiceOrderDetail = ServiceOrderSummary & {
 client: (NonNullable<ServiceOrderSummary['client']> & { document?: string; email?: string; phone?: string; address?: string }) | null
 laboratory?: { name: string; slug: string; document: string | null; phone: string | null; street: string | null
  city: string | null; postalCode: string | null; avatarUrl: string | null }
 guide: { next: GuideAction; samples: { sampleId: string; next: GuideAction }[]; progress: {
  registered: number; collected: number; inspected: number; analyzed: number; issued: number
 } }
 collectionRoutes?: OrderCollectionRoute[]
 samples: OrderSample[]
 reports: OrderReport[]
 soilAnalysisEnabled?: boolean
 pending: Record<WorkQueue, string[]> & { benchAssays?:{id:string;kind?:'DIRECT'|'SOIL'|'PIGMENTS';records:{stage:string}[]}[]
 soilAnalysis?: string[];benchAnalysis?:string[] }
}

export type OrderReceptionInput = {
 boxes: {routeId:string;receipt:BoxReceipt}[]
 samples: {sampleId:string;inspection:{condition:string;decision:InspectionDecision;reason?:string;arrival?:Arrival}}[]
 close:boolean
}

function orderRequest<T>(path: string, laboratoryId?: string, method = 'GET', payload?: object) {
 const query = laboratoryId ? '?' + new URLSearchParams({ laboratoryId }) : ''
 return request<T>('/service-orders' + path + query, {
  method, body: payload && JSON.stringify(payload),
 })
}

export type OfficialOrderVersion = { version: number; createdAt: string; archive: DocumentArchive | null }
const officialPath=(id:string)=>'/'+encodeURIComponent(id)+'/official-pdfs'

export const ordersService = {
 officialVersions: (id:string,lab?:string) => orderRequest<OfficialOrderVersion[]>(officialPath(id),lab),
 publishOfficial: (id:string,previous:number,lab?:string) =>
  orderRequest<{version:number}>(officialPath(id),lab,'POST',{previous}),
 downloadOfficial: (id:string,version:number,lab?:string) =>
  requestReportPreview('/service-orders'+officialPath(id)+'/'+version+(lab?'?'+new URLSearchParams({laboratoryId:lab}):'')),
 list: (lab?: string) => orderRequest<ServiceOrderSummary[]>('', lab),
 create: (data: ServiceOrderInput, lab?: string) => orderRequest<ServiceOrder>('', lab, 'POST', data),
 detail: (id: string, lab?: string) => orderRequest<ServiceOrderDetail>('/' + encodeURIComponent(id), lab),
 confirmCollection: (id: string, checkpoint: 'planning' | 'printing', routeIds: string[], lab?: string) =>
  orderRequest<ServiceOrderDetail>('/' + encodeURIComponent(id) + '/collection-confirmation', lab, 'POST', {checkpoint,routeIds}),
 executeFieldBatch: (id: string, entries: {routeId:string;stopId:string;input:object}[], lab?: string) =>
  orderRequest<void>('/' + encodeURIComponent(id) + '/field-execution', lab, 'POST', {entries}),
 receive: (id: string, input: OrderReceptionInput, lab?: string) => orderRequest<ServiceOrderDetail>('/' + encodeURIComponent(id) + '/reception', lab, 'POST', input),
 complete: (id: string, lab?: string) => orderRequest<ServiceOrderDetail>('/' + encodeURIComponent(id) + '/visit/complete', lab, 'POST'),
 detachSample: (orderId: string, sampleId: string, lab?: string) =>
  orderRequest<ServiceOrderDetail>('/' + encodeURIComponent(orderId) + '/samples/' + encodeURIComponent(sampleId), lab, 'DELETE'),
 attach: (orderId: string, kind: 'samples' | 'reports', id: string, lab?: string) =>
  orderRequest<ServiceOrderDetail>('/' + encodeURIComponent(orderId) + '/' + kind, lab, 'POST', { id }),
}
