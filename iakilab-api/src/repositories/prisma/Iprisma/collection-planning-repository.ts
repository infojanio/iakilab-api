import type { FieldRecordInput } from '../../../lib/field-record-input.js'
import type { CollectionOutcome } from '@prisma/client'

export type PointPlan = {
 locality: string; location: string; collectionType: string
 referencePoint?:string; pointCode?:string; interestedParty?:string; protocol?:string
 samples: { type: string; externalIdentification?: string; bottles: number }[]
}
export type FieldPlan = {
 name: string; collectorId: string; plannedDate: Date; points: PointPlan[]
}
export type RecurringPlan = Omit<FieldPlan, 'plannedDate'> & { recurrence: 'WEEKLY' | 'MONTHLY'; day: number }
export type FieldExecution = {
 fieldRecord?:FieldRecordInput
 outcome: CollectionOutcome; reason?: string; collectedAt?: Date; observations?: string
 bottles: { sampleId: string; number: number }[]
}

export type FieldExecutionEntry = { routeId: string; stopId: string; input: FieldExecution }

export interface CollectionPlanningRepository {
 options(lab: string): Promise<{ services: string[]; sampleTypes: string[] }>
 executeFieldBatch(lab: string, orderId: string, entries: FieldExecutionEntry[], actor: { id: string; name: string }): Promise<void>
 collectors(lab: string): Promise<{ id: string; name: string }[]>
 plans(lab: string): Promise<unknown[]>
 savePlan(lab: string, input: RecurringPlan, id?: string): Promise<unknown>
 generate(lab: string, id: string, month: string): Promise<{ created: number }>
 createField(lab: string, input: FieldPlan & { orderId?: string }): Promise<{ id: string }>
 executeField(lab: string, routeId: string, stopId: string, input: FieldExecution, actor: {id:string;name:string}): Promise<void>
 link(lab: string, routeId: string, orderId: string, sampleIds: string[]): Promise<void>
 complete(lab: string, id: string): Promise<void>
}
