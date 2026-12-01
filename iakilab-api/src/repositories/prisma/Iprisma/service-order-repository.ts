import type { Client, Report, ReportVersion, Sample, ServiceOrder } from '@prisma/client'

export type ServiceOrderData = Partial<Pick<
  ServiceOrder, 'number' | 'clientId' | 'internalUnit' | 'requestedService' | 'sampleOrigin' | 'deliveryDueDate'
>>

export type LinkedOrderReport = Pick<Report, 'id' | 'identification' | 'stage'> & {
  versions: Pick<ReportVersion, 'signatureStatus'>[]
}

export type ServiceOrderWorkflow = Pick<ServiceOrder, 'visitCompletedAt'> & {
  samples: Pick<Sample, 'active' | 'inspectionDecision' | 'analysisResult' | 'recollectionResolvedAt'>[]
  reports: LinkedOrderReport[]
}

export type ServiceOrderSummary = ServiceOrderWorkflow & ServiceOrder & {
  client: Pick<Client, 'id' | 'name'> | null
}

type OrderCollectionRoute = {
 id: string; plannedDate: Date; collector: string; name: string | null; dispatchedAt: Date | null
 stops: { id: string }[]
}

export type ServiceOrderDetail = Omit<ServiceOrderSummary, 'samples'> & {
  samples: (Sample & {collectionBottles: {
    stop: {location:string;locality:string|null;route:OrderCollectionRoute}
  }[]})[]
  collectionStops: { route: OrderCollectionRoute }[]
}

export interface ServiceOrderRepository {
  listOrders(laboratoryId: string): Promise<ServiceOrderSummary[]>
  order(laboratoryId: string, id: string): Promise<ServiceOrderDetail | null>
  createOrder(laboratoryId: string, data: ServiceOrderData): Promise<ServiceOrder | null>
  completeVisit(laboratoryId: string, id: string): Promise<void>
  attachSample(laboratoryId: string, orderId: string, sampleId: string): Promise<boolean>
  detachSample(laboratoryId: string, orderId: string, sampleId: string): Promise<boolean>
  attachReport(laboratoryId: string, orderId: string, reportId: string): Promise<boolean>
}
