import { DownloadReportPdfUseCase } from '../reports/download-report-pdf.js'

export function makeDownloadReportPdfUseCase(
  ...dependencies: ConstructorParameters<typeof DownloadReportPdfUseCase>
) {
  return new DownloadReportPdfUseCase(...dependencies)
}
