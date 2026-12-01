import { UpdateSampleUseCase } from '../samples/update-sample.js'

export function makeUpdateSampleUseCase(
  ...dependencies: ConstructorParameters<typeof UpdateSampleUseCase>
) {
  return new UpdateSampleUseCase(...dependencies)
}
