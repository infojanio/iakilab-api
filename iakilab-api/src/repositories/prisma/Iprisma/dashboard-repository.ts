import type { ReportStage } from '@prisma/client'

export interface DashboardRepository {
  metrics(
    lab: string,
  ): Promise<{
    total: number
    clients: number
    samples: number
    byStage: { stage: ReportStage; count: number }[]
    overview: DashboardOverview
  }>
}

export type DashboardOverview = {
  timeZone: string
  today: string
  month: string
  reception: number
  analysis: number
  bench: { unassigned: number; fill: number; review: number }
  publication: { ready: number; processing: number; failed: number }
  collectionsToday: number
  recollections: number
  issuance: { month: string; count: number }[]
  matrices: { id: string; name: string; count: number }[]
  activity: { id: string; kind: 'RECEIVED' | 'COLLECTION_COMPLETED' | 'RECOLLECTION_OPENED' | 'ISSUED'; recordId: string; label: string; at: string }[]
}
