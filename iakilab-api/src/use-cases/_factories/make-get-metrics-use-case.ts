import { GetMetricsUseCase } from '../dashboard/get-metrics.js'

export function makeGetMetricsUseCase(
  ...dependencies: ConstructorParameters<typeof GetMetricsUseCase>
) {
  return new GetMetricsUseCase(...dependencies)
}
