import type { StoredPdf } from './report-issuance-repository.js'

export interface OfficialOrderRepository {
  source(laboratoryId: string, orderId: string): Promise<{
    number: string; operationalClosedAt: Date | null; requestedService: string | null; internalUnit: string | null
    laboratory: { name: string }; client: { name: string } | null
    samples: { identification: string; type: string }[]
  } | null>
  versions(laboratoryId: string, orderId: string): Promise<{
    version: number; createdAt: Date; archive: { status: string; archivedAt: Date | null } | null
  }[]>
  file(laboratoryId: string, orderId: string, version: number): Promise<StoredPdf | null>
  publish(laboratoryId: string, orderId: string, actorId: string, previous: number, file: StoredPdf): Promise<void>
}
