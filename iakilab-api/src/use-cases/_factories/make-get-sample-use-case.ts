import { GetSampleUseCase } from '../samples/get-sample.js'

export function makeGetSampleUseCase(
  ...dependencies: ConstructorParameters<typeof GetSampleUseCase>
) {
  return new GetSampleUseCase(...dependencies)
}
