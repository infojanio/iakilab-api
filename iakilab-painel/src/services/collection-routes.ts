import type { Evaluation, Preparation } from './collection-preparation'
import type { BoxReceipt, FieldRecord } from './field-operations'
import { request } from './api'

export type Outcome = 'COLLECTED' | 'PARTIAL' | 'NOT_COLLECTED'
export const outcomeLabels: Record<Outcome, string> = {
 COLLECTED: 'Coletada', PARTIAL: 'Coleta parcial', NOT_COLLECTED: 'Não realizada',
}
export const dispatchLabels = {
 cooler: 'Caixa térmica', bottles: 'Frascos', reagents: 'Reagentes', sheets: 'Fichas', devices: 'Equipamentos',
}
export type DispatchItems = Partial<Record<keyof typeof dispatchLabels, string>>
export type Plan = { plannedDate: string; collector: string; collectorId?: string }
export type Candidate = {
 id: string; identification: string; serviceOrderId: string; orderNumber: string; location: string
}
export type PlannedStop = { sampleId: string; location: string; sheet: string; bottles: number }
export type Stop = PlannedStop & {
 id: string; serviceOrderId: string | null; orderNumber: string | null; sampleCode: string; outcome: Outcome | null
 reason: string | null; executedAt: string | null; executedBy: string | null
 fieldRecord?:FieldRecord|null
 referencePoint?:string|null; pointCode?:string|null; interestedParty?:string|null; protocol?:string|null
 locality: string | null; collectionType: string | null; collectedAt: string | null; observations: string | null
 plannedBottles: Bottle[]
 previousStop: {routeId: string} | null; nextStop: {routeId: string} | null
}
export type Route = Plan & {
 boxReceipt?:BoxReceipt|null
 preparation?:Preparation|null; dispatchEvidence?:Evaluation|null
 id: string; name: string | null; collectorId: string | null; completedAt: string | null; dispatchedAt: string | null; dispatchedBy: string | null; dispatchItems: DispatchItems | null; stops: Stop[]
}
export type RouteSummary = Plan & { id: string; name: string | null; completedAt: string | null; dispatchedAt: string | null; stopCount: number; executedCount: number }

export const formatBottleNumber = (number: number) => String(number).padStart(4, '0')

export type Collector = {id:string; name:string}
export type Bottle = {
 number:number; collected:boolean
 sample:{id:string;identification:string;active?:boolean;inspectionDecision?:string|null;type?:string;externalIdentification:string|null;serviceOrderId:string|null;serviceOrder?:{number:string}|null;recollectionOf?:{id:string;identification:string}|null}
}
export type PointPlan = {
 locality:string; location:string; collectionType:string
 referencePoint?:string; pointCode?:string;interestedParty?:string;protocol?:string
 samples:{type:string;externalIdentification?:string;bottles:number}[]
}
export type FieldPlan = {name:string; collectorId:string; plannedDate:string; points:PointPlan[]}
export type RecurringPlan = Omit<FieldPlan,'plannedDate'> & {recurrence:'WEEKLY'|'MONTHLY'; day:number}
export type SavedPlan = RecurringPlan & {id:string}

function routeRequest<T>(path: string, lab?: string, method = 'GET', data?: object, month?: string) {
 const query = new URLSearchParams()
 if (lab) query.set('laboratoryId', lab)
 if (month) query.set('month', month)
 return request<T>('/collection-routes' + path + (query.size ? '?' + query : ''), {
  method, body: data && JSON.stringify(data),
 })
}

export const collectionRoutesService = {
 options: (lab?:string) => routeRequest<{services:string[];sampleTypes:string[]}>('/planning-options',lab),
 collectors: (lab?:string) => routeRequest<Collector[]>('/collectors',lab),
 plans: (lab?:string) => routeRequest<SavedPlan[]>('/plans',lab),
 savePlan: (data:RecurringPlan,lab?:string,id?:string) =>
  routeRequest<SavedPlan>('/plans'+(id?'/'+id:''),lab,id?'PATCH':'POST',data),
 generate: (id:string,month:string,lab?:string) => routeRequest<{created:number}>('/plans/'+id+'/generate',lab,'POST',{month}),
 createField: (data:FieldPlan & {orderId?:string},lab?:string) => routeRequest<{id:string}>('/field',lab,'POST',data),
 fieldExecution: (id:string,stopId:string,data:object,lab?:string) => routeRequest<void>('/'+id+'/stops/'+stopId+'/field-execution',lab,'POST',data),
 linkOrder: (id:string,orderId:string,sampleIds:string[],lab?:string) => routeRequest<void>('/'+id+'/link-order',lab,'POST',{orderId,sampleIds}),
 complete: (id:string,lab?:string) => routeRequest<void>('/'+id+'/complete',lab,'POST'),
 list: (month: string, lab?: string) => routeRequest<RouteSummary[]>('', lab, 'GET', undefined, month),
 candidates: (lab?: string) => routeRequest<Candidate[]>('/candidates', lab),
 detail: (id: string, lab?: string) => routeRequest<Route>('/' + id, lab),
 create: (plan: Plan, stops: PlannedStop[], lab?: string) => routeRequest<Route>('', lab, 'POST', { ...plan, stops }),
 edit: (id: string, plan: Plan, stopIds: string[], lab?: string) => routeRequest<Route>('/' + id, lab, 'PATCH', { ...plan, stopIds }),
 dispatch: (id: string, items: DispatchItems & { preparation?: Preparation }, lab?: string) => routeRequest<Route>('/' + id + '/dispatch', lab, 'POST', items),
 execution: (id: string, stopId: string, outcome: Outcome, reason: string | undefined, lab?: string) =>
  routeRequest<Route>('/' + id + '/stops/' + stopId + '/execution', lab, 'POST', { outcome, reason }),
 reschedule: (id: string, stopId: string, plan: Plan, lab?: string) =>
  routeRequest<Route>('/' + id + '/stops/' + stopId + '/reschedule', lab, 'POST', plan),
}
