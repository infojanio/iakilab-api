import { request } from './api'
import type { SampleDTO } from '../types/report'

export const sampleOriginLabels = {
 OWN_COLLECTION: 'Coleta própria',
 EXTERNAL_DELIVERY: 'Entrega externa',
}
export type SampleOrigin = keyof typeof sampleOriginLabels
export type ServiceOrderInput = {
 clientId?: string
 internalUnit?: string
 requestedService: string
 sampleOrigin: SampleOrigin
 deliveryDueDate?: string
}
export type ServiceOrder = {
 id: string
 number: string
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
 executionPending?: boolean
}
export type OrderSample = Omit<SampleDTO,'collectedAt' | 'collectionOrigin'> & {
 collectedAt: string | null
 collectionOrigin?: {locality:string|null;location:string;outcome?:'COLLECTED'|'PARTIAL'|'NOT_COLLECTED'|null;route:Pick<OrderCollectionRoute,'id' | 'name'>}
}

export type ServiceOrderDetail = ServiceOrderSummary & {
 collectionRoutes?: OrderCollectionRoute[]
 samples: OrderSample[]
 reports: OrderReport[]
 pending: Record<WorkQueue, string[]>
}

function orderRequest<T>(path: string, laboratoryId?: string, method = 'GET', payload?: object) {
 const query = laboratoryId ? '?' + new URLSearchParams({ laboratoryId }) : ''
 return request<T>('/service-orders' + path + query, {
  method, body: payload && JSON.stringify(payload),
 })
}

export const ordersService = {
 list: (lab?: string) => orderRequest<ServiceOrderSummary[]>('', lab),
 create: (data: ServiceOrderInput, lab?: string) => orderRequest<ServiceOrder>('', lab, 'POST', data),
 detail: (id: string, lab?: string) => orderRequest<ServiceOrderDetail>('/' + encodeURIComponent(id), lab),
 complete: (id: string, lab?: string) => orderRequest<ServiceOrderDetail>('/' + encodeURIComponent(id) + '/visit/complete', lab, 'POST'),
 detachSample: (orderId: string, sampleId: string, lab?: string) =>
  orderRequest<ServiceOrderDetail>('/' + encodeURIComponent(orderId) + '/samples/' + encodeURIComponent(sampleId), lab, 'DELETE'),
 attach: (orderId: string, kind: 'samples' | 'reports', id: string, lab?: string) =>
  orderRequest<ServiceOrderDetail>('/' + encodeURIComponent(orderId) + '/' + kind, lab, 'POST', { id }),
}
