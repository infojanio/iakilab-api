import { ValidateReportUseCase } from '../reports/validate-report.js'

export function makeValidateReportUseCase(
  ...dependencies: ConstructorParameters<typeof ValidateReportUseCase>
) {
  return new ValidateReportUseCase(...dependencies)
}
