import { AppError } from '../../domain.js'
import type { PdfStorage } from '../../lib/pdf-storage.js'
import type { ReportRecord } from '../../repositories/prisma/Iprisma/reports-repository.js'
import { verifiedFile } from './report-dto.js'

export async function readPublishedPdf(storage: PdfStorage, report: ReportRecord | null) {
  const file = report && verifiedFile(report)
  if (!report || !file) throw new AppError(404, 'PUBLISHED_REPORT_NOT_FOUND')
  return storage.read(file.storageKey, file.sha256, file.byteLength)
}
