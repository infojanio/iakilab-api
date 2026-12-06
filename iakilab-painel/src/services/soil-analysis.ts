import { request, requestReportPreview } from './api'

export const soilFields = ['Ca', 'Mg', 'K', 'Na', 'H + Al', 'Al'] as const
export type SoilField = typeof soilFields[number]
export const chargeUnit = 'cmolc/dm³'
export type SoilEntries = Partial<Record<SoilField, { value: string; unit: typeof chargeUnit | 'mg/dm³' }>>

export type SoilCalculation = {
  original: SoilEntries
  missing: SoilField[]
  conversions: { field: SoilField; divisor: number }[]
  results: {
    label: string
    unit: string
    formula: string
    display: string | null
    operands: Record<string, string | null>
    reason: 'PENDING_INPUT' | 'ZERO_DENOMINATOR' | null
  }[]
}

export type SoilSheet = {
  version: number
  revision: number
  stage: 'DRAFT' | 'IN_REVIEW' | 'RETURNED' | 'APPROVED'
  calculation: SoilCalculation
  reviewNote?: string
}

type Availability = { enabled: false } | {
  enabled: true
  current: SoilSheet | null
  approvedVersion?: number
  canReview: boolean
  massMethodValidated: boolean
}

export function soilAnalysisService(sampleId: string, lab?: string) {
  const path = '/samples/' + encodeURIComponent(sampleId) + '/soil-analysis'
  const query = lab ? '?' + new URLSearchParams({ laboratoryId: lab }) : ''
  const post = (body: unknown) => ({ method: 'POST', body: JSON.stringify(body) })
  return {
    get: () => request<Availability>(path + query),
    preview: (entries: SoilEntries, signal: AbortSignal) =>
      request<SoilCalculation>(path + '/preview' + query, { ...post({ entries }), signal }),
    change: (action: 'save' | 'submit' | 'approve' | 'return', sheet: SoilSheet | null, payload = {}) =>
      request<SoilSheet>(path + query, post({
        action, expected: sheet ? { version: sheet.version, revision: sheet.revision } : null, ...payload,
      })),
    pdf: (version: number) => requestReportPreview(path + '/versions/' + version + '/pdf' + query),
  }
}
