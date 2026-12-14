import { AppError, type Actor } from '../../domain.js'
import { verifiedArchiveBytes } from '../../lib/document-archive.js'
import type { PdfStorage } from '../../lib/pdf-storage.js'
import { reportZip } from '../../lib/report-zip.js'
import type { ReportExportRepository } from '../../repositories/prisma/Iprisma/report-export-repository.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

const unavailable = () => new AppError(409, 'REPORT_ZIP_FILE_UNAVAILABLE')

export class ExportLaboratoryReports {
  constructor(private repository: ReportExportRepository, private storage: PdfStorage) {}

  async execute(actor: Actor, laboratoryId: string, from: Date | undefined, signal: AbortSignal) {
    // Administrative delivery also covers former subscribers. Regular tenant checks stay unchanged.
    requirePlatformAdmin(actor)
    try {
      const lab = await this.repository.issuedVersions(laboratoryId, from)
      if (!lab) throw new AppError(404, 'LABORATORY_NOT_FOUND')
      if (!lab.versions.length) throw new AppError(404, 'REPORT_ZIP_EMPTY')
      const manifest = lab.versions.map((row, index) => {
        const file = row.files[0]
        if (!row.issuedAt || !file || !file.storageKey.startsWith(laboratoryId + '/') ||
            file.sha256 !== row.signedSha256) throw unavailable()
        const { identification, rectificationNumber } = row.report
        const safe = identification.normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 80)
        const version = rectificationNumber + 1
        const filename = (index + 1) + '-' + safe + '-v' + version + '-r' + row.number + '.pdf'
        return { identification, issuedAt: row.issuedAt, version, revision: row.number, filename, sha256: file.sha256 }
      })
      const entries = manifest.map(({ filename }, index) => ({
        name: filename,
        read: async () => {
          const { storageKey, sha256, byteLength } = lab.versions[index].files[0]
          const bytes = await this.storage.read(storageKey, sha256, byteLength, laboratoryId).catch(() => { throw unavailable() })
          if (!verifiedArchiveBytes(bytes, { sha256, byteLength })) throw unavailable()
          return bytes
        },
      }))
      return await reportZip(entries, Buffer.from(JSON.stringify(manifest, null, 2)), signal)
    } catch (error) {
      if (error instanceof AppError) throw error
      throw new AppError(500, 'REPORT_ZIP_FAILED')
    }
  }
}
