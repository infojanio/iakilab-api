import type { Client, CollectionStop, Report, ReportVersion, Sample, ServiceOrder } from '@prisma/client'

export type ServiceOrderData = Partial<Pick<
  ServiceOrder, 'number' | 'clientId' | 'internalUnit' | 'requestedService' | 'sampleOrigin' | 'deliveryDueDate'
>>

export type LinkedOrderReport = Pick<Report, 'id' | 'identification' | 'stage'> & {
  versions: Pick<ReportVersion, 'signatureStatus'>[]
}

export type ServiceOrderWorkflow = Pick<ServiceOrder, 'visitCompletedAt'> & Partial<Pick<ServiceOrder, 'sampleOrigin'>> & {
  samples: (Pick<Sample, 'active' | 'inspectionDecision' | 'analysisResult' | 'recollectionResolvedAt'> & {
    collectedAt?: Date | null
    collectionBottles?: { stop: Pick<CollectionStop, 'outcome'> }[]
    collectionStops?: Pick<CollectionStop, 'outcome'>[]
  })[]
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
    collected: boolean
    stop: Pick<CollectionStop, 'location' | 'locality' | 'outcome'> & {route:OrderCollectionRoute}
  }[]; collectionStops: (Pick<CollectionStop, 'location' | 'locality' | 'outcome'> & {route:OrderCollectionRoute})[]})[]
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
