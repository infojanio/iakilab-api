import { request } from './api'

export const analysisLabels = { soil: 'Análise de solo', pigments: 'Clorofila e feofitina' }
export const analysisPaths = { soil: '/soil-analysis', pigments: '/pigment-analysis' }
export type AnalysisKind = keyof typeof analysisLabels
export type AnalysisAvailability = Record<AnalysisKind, boolean>
export const analysisStages = {
 UNSTARTED: 'Aguardando lançamento', DRAFT: 'Rascunho', IN_REVIEW: 'Em revisão',
 RETURNED: 'Devolvida', APPROVED: 'Aprovada',
}
type Stage = keyof typeof analysisStages
export type AnalysisRow = {
 id: string; identification: string; collectedAt: string; collectionPoint: string | null
 origin: string; orderNumber: string | null; stage: Exclude<Stage, 'UNSTARTED'> | null
}

function query(lab?: string, filters?: Record<string, string>) {
 return '?' + new URLSearchParams({ ...filters, ...(lab ? { laboratoryId: lab } : {}) })
}

export const analysisWorklists = {
 availability: (lab?: string, signal?: AbortSignal) =>
  request<AnalysisAvailability>('/analysis-worklists' + query(lab), { signal }),
 list: (kind: AnalysisKind, lab: string | undefined, filters: Record<string, string>, signal?: AbortSignal) =>
  request<{ rows: AnalysisRow[]; hasNext: boolean }>('/analysis-worklists/' + kind + query(lab, filters), { signal }),
}
