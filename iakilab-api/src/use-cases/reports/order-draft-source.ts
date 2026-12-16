export type OrderDraftSource = {
  orderId: string
  sampleIds: string[]
  requestId: string
  bench: Record<string, string>
  calculations?: Record<string, number>
  resultChoices?: Record<string,string>
  assays?: Record<string, { sampleId:string; methodId:string; methodVersion:number; revision:number }>
  soilAnalysisRequired?: true
}

export function orderDraftSource(data: unknown): OrderDraftSource | undefined {
  return (data as { orderSource?: OrderDraftSource } | null)?.orderSource
}

export function reportSampleKind(type: string) {
  const normalized = type.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
  if (/^(agua|water|efluente|efluentes)\b/.test(normalized)) return 'WATER'
  if (/^(solo|soil)\b/.test(normalized)) return 'SOIL'
}
