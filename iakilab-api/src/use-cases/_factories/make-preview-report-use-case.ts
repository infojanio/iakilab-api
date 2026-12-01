import { PreviewReportUseCase } from '../reports/preview-report.js'

export function makePreviewReportUseCase(
  ...dependencies: ConstructorParameters<typeof PreviewReportUseCase>
) {
  return new PreviewReportUseCase(...dependencies)
}
