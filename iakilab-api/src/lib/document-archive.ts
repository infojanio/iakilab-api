import { digest } from './crypto.js'
import type { PdfStorage } from './pdf-storage.js'

export type ArchiveFile = { storageKey: string; objectKey: string; sha256: string; byteLength: number }
export interface ArchiveObjects {
  read(key: string, maxBytes: number): Promise<Buffer | undefined>
  create(key: string, bytes: Buffer): Promise<void>
}
export class ArchiveConflict extends Error {}

export function verifiedArchiveBytes(bytes: Buffer | undefined, file: Pick<ArchiveFile, 'sha256' | 'byteLength'>) {
  return bytes !== undefined && bytes.length === file.byteLength && digest(bytes) === file.sha256
}

export async function copyToArchive(local: PdfStorage, remote: ArchiveObjects, file: ArchiveFile) {
  const existing = await remote.read(file.objectKey, file.byteLength)
  if (existing) {
    if (!verifiedArchiveBytes(existing, file)) throw new ArchiveConflict()
    return
  }
  const bytes = await local.read(file.storageKey, file.sha256, file.byteLength)
  await remote.create(file.objectKey, bytes)
  const confirmed = await remote.read(file.objectKey, file.byteLength)
  if (!confirmed) throw new Error('ARCHIVE_CONFIRMATION_MISSING')
  if (!verifiedArchiveBytes(confirmed, file)) throw new ArchiveConflict()
}
