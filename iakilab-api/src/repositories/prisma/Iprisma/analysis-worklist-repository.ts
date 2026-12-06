import type { SampleAnalysisKind, SoilAnalysisStage } from '@prisma/client'

export type AnalysisWorklistQuery = {
  page: number
  search?: string
  stage?: SoilAnalysisStage | 'UNSTARTED'
  sampleId?: string
}

export type AnalysisWorklistRow = {
  id: string
  identification: string
  collectedAt: Date
  collectionPoint: string | null
  origin: string
  orderNumber: string | null
  stage: SoilAnalysisStage | null
}

export interface AnalysisWorklistRepository {
  list(laboratoryId: string, kind: SampleAnalysisKind, query: AnalysisWorklistQuery): Promise<{
    rows: AnalysisWorklistRow[]
    hasNext: boolean
  }>
}
