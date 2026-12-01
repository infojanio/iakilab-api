import { DownloadLegacyReportUseCase } from '../reports/download-legacy-report.js'

export function makeDownloadLegacyReportUseCase(
  ...dependencies: ConstructorParameters<typeof DownloadLegacyReportUseCase>
) {
  return new DownloadLegacyReportUseCase(...dependencies)
}
