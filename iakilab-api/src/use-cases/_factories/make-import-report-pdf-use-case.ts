import { ImportReportPdfUseCase } from '../reports/import-report-pdf.js'

export function makeImportReportPdfUseCase(
  ...dependencies: ConstructorParameters<typeof ImportReportPdfUseCase>
) {
  return new ImportReportPdfUseCase(...dependencies)
}
