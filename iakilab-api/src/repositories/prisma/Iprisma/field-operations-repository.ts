import type { BoxReceiptInput, FieldProfileInput } from '../../../lib/field-record-input.js'

export type RecollectionPlan = {routeId:string} | {plannedDate:Date;collectorId:string}
export type CorrectionKind='FIELD'|'BOX'|'INSPECTION'
export type Correction={reason:string;description:string}
export interface FieldOperationsRepository {
 corrections(lab:string,kind:CorrectionKind,id:string):Promise<unknown[]>
 addCorrection(lab:string,kind:CorrectionKind,id:string,data:Correction,actor:{id:string;name:string}):Promise<unknown>
 profiles(lab:string):Promise<unknown[]>
 saveProfile(lab:string,data:FieldProfileInput):Promise<unknown>
 receiveBox(lab:string,routeId:string,data:BoxReceiptInput,actor:{id:string;name:string}):Promise<void>
 recollect(lab:string,sampleId:string,plan:RecollectionPlan,actor:{id:string;name:string}):Promise<unknown>
}
