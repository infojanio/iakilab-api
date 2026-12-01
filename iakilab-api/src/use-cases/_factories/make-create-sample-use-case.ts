import { CreateSampleUseCase } from '../samples/create-sample.js'

export function makeCreateSampleUseCase(
  ...dependencies: ConstructorParameters<typeof CreateSampleUseCase>
) {
  return new CreateSampleUseCase(...dependencies)
}
