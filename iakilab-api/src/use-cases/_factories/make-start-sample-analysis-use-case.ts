import { StartSampleAnalysisUseCase } from '../samples/start-sample-analysis.js'

export function makeStartSampleAnalysisUseCase(
  ...dependencies: ConstructorParameters<typeof StartSampleAnalysisUseCase>
) {
  return new StartSampleAnalysisUseCase(...dependencies)
}
