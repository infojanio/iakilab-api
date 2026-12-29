import type { BoxReceiptInput } from '../../../lib/field-record-input.js'
import type { InspectionData } from './samples-repository.js'
import type { Client, CollectionStop, Laboratory, Report, ReportVersion, Sample, ServiceOrder, SoilAnalysis } from '@prisma/client'

export type ServiceOrderData = Partial<Pick<
  ServiceOrder, 'number' | 'clientId' | 'internalUnit' | 'requestedService' | 'contractedPackageId' | 'sampleOrigin' | 'deliveryDueDate'
>>

export type LinkedOrderReport = Pick<Report, 'id' | 'identification' | 'stage'> & Partial<Pick<Report,'kind'>> & {
  versions: Pick<ReportVersion, 'signatureStatus'>[]
  draftData?: Report['draftData']
  events?: { action: string; reason: string | null }[]
}

export type ServiceOrderWorkflow = Pick<ServiceOrder, 'visitCompletedAt'> & Partial<Pick<ServiceOrder, 'sampleOrigin' | 'operationalClosedAt'>> & {
  samples: (Pick<Sample, 'active' | 'inspectionDecision' | 'analysisResult' | 'recollectionResolvedAt'> & Partial<Pick<Sample, 'id' | 'type'>> & {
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
 boxReceipt?: unknown
}

export type ServiceOrderDetail = Omit<ServiceOrderSummary, 'samples' | 'client'> & {
  client: (Pick<Client, 'id' | 'name'> & Partial<Pick<Client, 'document' | 'email' | 'phone' | 'address'>>) | null
  laboratory?: Pick<Laboratory, 'name' | 'slug' | 'document' | 'phone' | 'street' | 'city' | 'postalCode' | 'avatarUrl'>
  samples: (Sample & { benchAssays?: {id:string;method?:{definition:unknown};records:{stage:string}[]}[]; soilAnalyses?: Pick<SoilAnalysis, 'kind' | 'stage' | 'calculation' | 'version' | 'revision'>[]; collectionBottles: {
    collected: boolean
    stop: Pick<CollectionStop, 'id' | 'location' | 'locality' | 'outcome'> & {route:OrderCollectionRoute}
  }[]; collectionStops: (Pick<CollectionStop, 'id' | 'location' | 'locality' | 'outcome'> & {route:OrderCollectionRoute})[]})[]
  collectionStops: (Pick<CollectionStop, 'id' | 'location' | 'locality' | 'outcome'> & { route: OrderCollectionRoute })[]
}

export type OrderReception = {
  boxes: { routeId: string; receipt: BoxReceiptInput }[]
  samples: { sampleId: string; inspection: InspectionData }[]
  close: boolean
}

export type OrderCollectionCheckpoint = 'planning' | 'printing'

export interface ServiceOrderRepository {
  listOrders(laboratoryId: string): Promise<ServiceOrderSummary[]>
  order(laboratoryId: string, id: string): Promise<ServiceOrderDetail | null>
  createOrder(laboratoryId: string, data: ServiceOrderData): Promise<ServiceOrder | null>
  confirmCollection(laboratoryId: string, id: string, checkpoint: OrderCollectionCheckpoint, routeIds: string[]): Promise<void>
  receiveOrder(laboratoryId: string, id: string, input: OrderReception, actor: { id: string; name: string }): Promise<void>
  completeVisit(laboratoryId: string, id: string): Promise<void>
  attachSample(laboratoryId: string, orderId: string, sampleId: string): Promise<boolean>
  detachSample(laboratoryId: string, orderId: string, sampleId: string): Promise<boolean>
  attachReport(laboratoryId: string, orderId: string, reportId: string): Promise<boolean>
}
