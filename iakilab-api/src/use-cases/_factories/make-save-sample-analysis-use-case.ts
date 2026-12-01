import { SaveSampleAnalysisUseCase } from '../samples/save-sample-analysis.js'

export function makeSaveSampleAnalysisUseCase(
  ...dependencies: ConstructorParameters<typeof SaveSampleAnalysisUseCase>
) {
  return new SaveSampleAnalysisUseCase(...dependencies)
}
