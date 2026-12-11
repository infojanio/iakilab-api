import type { PdfStorage } from '../../lib/pdf-storage.js'
import type { ReportsRepository } from '../../repositories/prisma/Iprisma/reports-repository.js'
import { makeListReportsUseCase } from './make-list-reports-use-case.js'
import { makeGetReportUseCase } from './make-get-report-use-case.js'
import { makeDownloadReportPdfUseCase } from './make-download-report-pdf-use-case.js'

export function makeReportReadingUseCases(repository: ReportsRepository, storage: PdfStorage, archive?: Parameters<typeof makeGetReportUseCase>[1]) {
  return {
    listReports: makeListReportsUseCase(repository),
    getReport: makeGetReportUseCase(repository, archive),
    downloadReportPdf: makeDownloadReportPdfUseCase(repository, storage),
  }
}
