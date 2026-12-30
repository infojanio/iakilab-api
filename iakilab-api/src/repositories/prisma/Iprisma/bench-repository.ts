import type { DraftRef, SaveDraft } from '../../../use-cases/bench/drafts.js'
import type { PackageDefinition, PackageAssignment } from '../../../use-cases/bench/packages.js'
import type { BenchMethod, BenchRecord } from '@prisma/client'
import type { BenchCalculation, Definition, Readings } from '../../../use-cases/bench/calculation.js'

export type BatchReading = { assayId: string; sampleId: string; revision: number; readings: Readings }
export type MethodChange =
  | { action:'create'; definition:Definition; reason:string; previousId?:string }
  | { action:'configure'; id:string; revision:number; definition:Definition; reason:string }
  | { action:'submit'; id:string; revision:number; readings:Readings; expected:Record<string,string> }
  | { action:'submit-document'|'approve'|'archive'; id:string; revision:number }

export interface BenchRepository {
  packages(lab:string,versions?:'all'): Promise<unknown[]>
  sheetDrafts(lab:string,matrix:string,id?:string):Promise<unknown[]>
  saveSheet(lab:string,actor:string,command:SaveDraft):Promise<unknown>
  publishPackage(lab:string,actor:string,definition:PackageDefinition,previousId?:string,draft?:DraftRef):Promise<unknown>
  assignPackage(lab:string,actor:string,command:PackageAssignment):Promise<unknown>
  methods(lab: string): Promise<BenchMethod[]>
  changeMethod(lab: string, actor: string, change: MethodChange,
    evidence: (method: BenchMethod, readings: Readings, expected: Record<string,string>) => BenchCalculation, checkDocument?: (method: BenchMethod) => void): Promise<BenchMethod>
  workspace(lab: string, orderId: string): Promise<unknown>
  projection(lab:string,orderId:string,sampleIds:string[]): Promise<unknown>
  assign(lab: string, actor: string, orderId: string, sampleIds: string | string[], methodId: string, parameterKeys?: string[]): Promise<unknown>
  batch(lab: string, actor: string, orderId: string, rows: BatchReading[], save: boolean,
    calculate: (method: BenchMethod, readings: Readings, parameterKeys?: string[]) => BenchCalculation): Promise<unknown>
  submitBatch(lab:string, actor:string, orderId:string, methodId:string,
    rows:Omit<BatchReading,'readings'>[],note?:string):Promise<{submitted:number}>
  review(lab:string, actor:string, orderId:string, assayId:string, revision:number,
    action:'submit'|'approve'|'return', note?:string): Promise<BenchRecord>
}
