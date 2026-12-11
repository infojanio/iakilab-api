import type { InspectionDecision, SoilAnalysis } from '@prisma/client'
import type { SoilCalculation } from '../../../use-cases/soil-analysis/calculate.js'

export type SoilRevision = { version: number; revision: number }
export type SoilChange<Calculation = SoilCalculation> =
  | { action: 'save'; expected: SoilRevision | null; calculation: Calculation }
  | { action: 'submit' | 'approve'; expected: SoilRevision }
  | { action: 'return'; expected: SoilRevision; note: string }

export type SoilReviewEvent = { action: SoilChange['action']; actorId: string; occurredAt: string; revision: number; note?: string }
export type SoilHistory = { version: number; stage: SoilAnalysis['stage']; events: (SoilReviewEvent & { author?: string })[] }

export interface SoilAnalysisRepository<Calculation = SoilCalculation> {
  sample(lab: string, id: string, orderId?: string): Promise<{ type: string; identification: string; inspectionDecision: InspectionDecision | null } | null>
  history?(lab: string, id: string): Promise<SoilHistory[]>
  latest(lab: string, id: string, approved?: boolean, version?: number): Promise<SoilAnalysis | null>
  change(lab: string, id: string, actor: string, change: SoilChange<Calculation>, orderId?: string): Promise<SoilAnalysis>
}
