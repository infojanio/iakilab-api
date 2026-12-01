import { GetPublicReportUseCase } from '../reports/get-public-report.js'

export function makeGetPublicReportUseCase(
  ...dependencies: ConstructorParameters<typeof GetPublicReportUseCase>
) {
  return new GetPublicReportUseCase(...dependencies)
}
