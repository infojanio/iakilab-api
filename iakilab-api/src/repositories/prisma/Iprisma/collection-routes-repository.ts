import type { Preparation } from '../../../lib/collection-preparation-input.js'
import type { CollectionOutcome, CollectionRoute, CollectionStop, Sample } from '@prisma/client'

export type RoutePlan = { plannedDate: Date; collector: string; collectorId?: string }
export type PlannedStop = { sampleId: string; location: string; sheet: string; bottles: number }
export type DispatchItems = Partial<Record<'cooler' | 'bottles' | 'reagents' | 'sheets' | 'devices', string>>
export type CollectionActor = { name: string; at: Date }
export type RouteDetail = CollectionRoute & {
  stops: (CollectionStop & {
    plannedBottles: {
      number: number; collected: boolean
      sample: Pick<Sample, 'active' | 'inspectionDecision'> & { id: string; identification: string; type:string; externalIdentification: string | null; serviceOrderId: string | null; serviceOrder: { number: string } | null; recollectionOf:{id:string;identification:string}|null }
    }[]
    previousStop: { routeId: string } | null
    nextStop: { routeId: string } | null
  })[]
}

export type CollectionCandidate = {
  id: string; identification: string; serviceOrderId: string; orderNumber: string; location: string
}
export type RouteListItem = Pick<CollectionRoute, 'id' | 'name' | 'plannedDate' | 'collector' | 'dispatchedAt' | 'completedAt'> & {
  stops: Pick<CollectionStop, 'outcome'>[]
}

export interface CollectionRoutesRepository {
  list(lab: string, start: Date, end: Date): Promise<RouteListItem[]>
  candidates(lab: string): Promise<CollectionCandidate[]>
  detail(lab: string, routeId: string): Promise<RouteDetail | null>
  create(lab: string, plan: RoutePlan, stops: PlannedStop[]): Promise<string>
  edit(lab: string, routeId: string, plan: RoutePlan, stopIds: string[]): Promise<void>
  dispatch(lab: string, routeId: string, items: DispatchItems, actor: CollectionActor, preparation?: Preparation): Promise<void>
  executeStop(lab: string, routeId: string, stopId: string, outcome: CollectionOutcome, reason: string | undefined, actor: CollectionActor): Promise<void>
  reschedule(lab: string, routeId: string, stopId: string, plan: RoutePlan): Promise<string>
}
