import type { PdfStorage } from '../../lib/pdf-storage.js'
import type { ReportExportRepository } from '../../repositories/prisma/Iprisma/report-export-repository.js'
import { ExportLaboratoryReports } from '../laboratories/export-laboratory-reports.js'

export function makeExportLaboratoryReports(reports: ReportExportRepository, storage: PdfStorage) {
  return new ExportLaboratoryReports(reports, storage)
}
