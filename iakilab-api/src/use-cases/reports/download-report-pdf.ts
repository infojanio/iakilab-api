import type { PdfStorage } from '../../lib/pdf-storage.js'
import { AppError } from '../../domain.js'
import type { ReportsRepository } from '../../repositories/prisma/Iprisma/reports-repository.js'

import { originalFile, verifiedFile } from './report-dto.js'

export class DownloadReportPdfUseCase {
  constructor(
    private repo: Pick<ReportsRepository, 'find'>,
    private storage: PdfStorage,
  ) {}

  async execute(lab: string, id: string, variant: 'signed' | 'original' = 'signed') {
    const r = await this.repo.find(lab, id)
    if (!r) throw new AppError(404, 'REPORT_NOT_FOUND')
    const file = variant === 'original' ? originalFile(r) : verifiedFile(r)
    if (!file)
      throw new AppError(
        409,
        variant === 'original' ? 'ORIGINAL_PDF_NOT_AVAILABLE' : 'SIGNED_PDF_NOT_AVAILABLE',
      )
    const bytes = await this.storage.read(file.storageKey, file.sha256, file.byteLength)
    return { fileId: file.id, bytes }
  }
}
