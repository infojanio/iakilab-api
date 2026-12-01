import { AppError } from '../../domain.js'

export function requireReportResults(kind: string, data: unknown) {
  const snapshot = data as {
    waterResults?: { result?: string }[]
    soilSamples?: { results?: Record<string, string> }[]
  }
  const waterReady = kind === 'WATER' && snapshot.waterResults?.some((row) => row.result?.trim())
  const soilReady =
    kind === 'SOIL' &&
    snapshot.soilSamples?.some((row) =>
      Object.values(row.results ?? {}).some((value) => value.trim()),
    )
  if (!waterReady && !soilReady) throw new AppError(422, 'REPORT_RESULTS_REQUIRED')
}
