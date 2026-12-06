import { request, requestReportPreview } from './api'

export function isPigmentSample(type: string) {
 return /^(agua|water|efluente|efluentes)\b/i.test(type.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim())
}

export const pigmentReadings = [
 ['before664', '664 nm antes'], ['before750', '750 nm antes'],
 ['after665', '665 nm depois'], ['after750', '750 nm depois'],
] as const
export type Reading = typeof pigmentReadings[number][0]
export type PigmentEntries = {
 volumeMl?: string | null
 original: Partial<Record<Reading, string | null>>
 dilution?: { factor?: string | null; readings: Partial<Record<Reading, string | null>> } | null
}
type Result = { raw: string | null; reportable: string | null; display: string | null; unit: string }
export type PigmentCalculation = {
 entries: PigmentEntries
 method: { version: string; extractMl: string; pathCm: string; coefficient: string; quotient: string; minimumAbsorbance: string; maximumAbsorbance: string }
 corrected: { a: string | null; d: string | null; v2: string | null; k: string | null }
 dilutionFactor: string | null
 missing: string[]
 alerts: { source: string; value: string; range: 'LOW' | 'HIGH' }[]
 occurrences: string[]
 chlorophyll: Result
 pheophytin: Result
}
export type PigmentSheet = {
 version: number
 revision: number
 stage: 'DRAFT' | 'IN_REVIEW' | 'RETURNED' | 'APPROVED'
 calculation: PigmentCalculation
 reviewNote?: string
}
type Disabled = { enabled: false }
type SampleView = Disabled | { enabled: true; current: PigmentSheet | null; approvedVersion?: number; canReview: boolean }
export type PigmentSample = {
 id: string; identification: string; collectionPoint?: string | null; origin?: string; collectedAt?: string | null; sheet: PigmentSheet | null
}
type OrderView = Disabled | { enabled: true; samples: PigmentSample[] }
export type PigmentBatchResult = { sampleId: string } & ({ saved: true; sheet: PigmentSheet } | { saved: false; code: string })
export type PigmentBatchRow = { sampleId: string; expected: { version: number; revision: number } | null; entries: PigmentEntries }

export function revisionOf(sheet: PigmentSheet | null) {
 return sheet ? { version: sheet.version, revision: sheet.revision } : null
}

export function pigmentAnalysisService(lab?: string) {
 const query = lab ? '?' + new URLSearchParams({ laboratoryId: lab }) : ''
 const sample = (id: string) => '/samples/' + encodeURIComponent(id) + '/pigment-analysis'
 const order = (id: string) => '/service-orders/' + encodeURIComponent(id) + '/pigment-analysis'
 const post = (body: unknown) => ({ method: 'POST', body: JSON.stringify(body) })
 return {
  sample: (id: string) => request<SampleView>(sample(id) + query),
  order: (id: string) => request<OrderView>(order(id) + query),
  preview: (id: string, entries: PigmentEntries, signal: AbortSignal) =>
   request<PigmentCalculation>(sample(id) + '/preview' + query, { ...post({ entries }), signal }),
  change: (id: string, action: 'save' | 'submit' | 'approve' | 'return', sheet: PigmentSheet | null, payload = {}) =>
   request<PigmentSheet>(sample(id) + query, post({ action, expected: revisionOf(sheet), ...payload })),
  batch: (id: string, rows: PigmentBatchRow[]) =>
   request<{ results: PigmentBatchResult[] }>(order(id) + query, post({ rows })),
  pdf: (id: string, version: number) => requestReportPreview(sample(id) + '/versions/' + version + '/pdf' + query),
 }
}
