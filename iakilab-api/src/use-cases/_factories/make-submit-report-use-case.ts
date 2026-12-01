import { SubmitReportUseCase } from '../reports/submit-report.js'

export function makeSubmitReportUseCase(
  ...dependencies: ConstructorParameters<typeof SubmitReportUseCase>
) {
  return new SubmitReportUseCase(...dependencies)
}
