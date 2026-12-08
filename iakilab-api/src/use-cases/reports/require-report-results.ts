import { AppError } from '../../domain.js'
import { orderDraftSource } from './order-draft-source.js'

export function requireReportResults(kind: string, data: unknown) {
  const snapshot = data as {
    waterResults?: { result?: string }[]
    soilSamples?: {
      id?: string
      analyticalCode?: string
      identification?: string
      receivedDate?: string
      property?: string
      results?: Record<string, string>
    }[]
    orderReference?: string
    sampleCode?: string
    sampleOrigin?: string
    collectionDate?: string
    entryDate?: string
    municipality?: string
    sampleType?: string
    collectionAgent?: string
    property?: string
  }
  const waterReady = kind === 'WATER' && snapshot.waterResults?.some(row => row.result?.trim())
  const soilReady = kind === 'SOIL' && snapshot.soilSamples?.some(sample => hasResults(sample.results))
  const source = orderDraftSource(data)
  if (source) {
    if (source.sampleIds.some(id => !source.bench[id]?.trim() && !source.calculations?.[id])) {
      throw new AppError(422, 'REPORT_SOURCE_PENDING')
    }
    const samples = snapshot.soilSamples
    const hasSoilResults = samples?.length === source.sampleIds.length &&
      source.sampleIds.every(id => samples.some(sample => sample.id === id &&
        sample.analyticalCode?.trim() && sample.identification?.trim() &&
        (snapshot.property?.trim() || sample.property?.trim()) &&
        (snapshot.entryDate?.trim() || sample.receivedDate?.trim()) && hasResults(sample.results)))
    const hasWaterFields = snapshot.entryDate?.trim() && snapshot.sampleCode?.trim() &&
      snapshot.sampleOrigin?.trim() && snapshot.collectionDate?.trim() &&
      snapshot.sampleType?.trim() && snapshot.collectionAgent?.trim()
    if (!snapshot.orderReference?.trim() || !snapshot.municipality?.trim() ||
      (kind === 'WATER' && !hasWaterFields) ||
      (kind === 'SOIL' && !hasSoilResults)) {
      throw new AppError(422, 'REPORT_SOURCE_REQUIRED')
    }
  }
  if (!waterReady && !soilReady) throw new AppError(422, 'REPORT_RESULTS_REQUIRED')
}

function hasResults(results?: Record<string, string>) {
  return Object.values(results ?? {}).some(value => value.trim())
}
