import { GetReportUseCase } from '../reports/get-report.js'

export function makeGetReportUseCase(
  ...dependencies: ConstructorParameters<typeof GetReportUseCase>
) {
  return new GetReportUseCase(...dependencies)
}
