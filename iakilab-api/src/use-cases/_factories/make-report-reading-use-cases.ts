import type { PdfStorage } from '../../lib/pdf-storage.js'
import type { ReportsRepository } from '../../repositories/prisma/Iprisma/reports-repository.js'
import { makeListReportsUseCase } from './make-list-reports-use-case.js'
import { makeGetReportUseCase } from './make-get-report-use-case.js'
import { makeDownloadReportPdfUseCase } from './make-download-report-pdf-use-case.js'

export function makeReportReadingUseCases(repository: ReportsRepository, storage: PdfStorage) {
  return {
    listReports: makeListReportsUseCase(repository),
    getReport: makeGetReportUseCase(repository),
    downloadReportPdf: makeDownloadReportPdfUseCase(repository, storage),
  }
}
