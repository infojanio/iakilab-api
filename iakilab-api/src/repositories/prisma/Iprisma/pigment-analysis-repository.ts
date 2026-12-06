import type { PigmentCalculation } from '../../../use-cases/pigment-analysis/calculate.js'
import type { SoilAnalysisRepository } from './soil-analysis-repository.js'

type SamplingDetails = {
  identification: string
  collectedAt: Date | null
  collectionPoint: string | null
  origin: string
}
export interface PigmentAnalysisRepository extends SoilAnalysisRepository<PigmentCalculation> {
  order(lab: string, id: string): Promise<(SamplingDetails & { id: string })[] | null>
}
