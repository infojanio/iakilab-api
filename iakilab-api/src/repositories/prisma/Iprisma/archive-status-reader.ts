import type { DocumentArchiveStatus } from '@prisma/client'

export interface ArchiveStatusReader {
  status(laboratoryId: string, storageKey: string): Promise<{
    status: DocumentArchiveStatus
    archivedAt: Date | null
  } | null>
}
