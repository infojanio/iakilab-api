import { DownloadPublicReportUseCase } from '../reports/download-public-report.js'

export function makeDownloadPublicReportUseCase(
  ...dependencies: ConstructorParameters<typeof DownloadPublicReportUseCase>
) {
  return new DownloadPublicReportUseCase(...dependencies)
}
