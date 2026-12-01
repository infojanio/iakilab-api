import { ReturnReportUseCase } from '../reports/return-report.js'

export function makeReturnReportUseCase(
  ...dependencies: ConstructorParameters<typeof ReturnReportUseCase>
) {
  return new ReturnReportUseCase(...dependencies)
}
