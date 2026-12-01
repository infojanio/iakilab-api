import { InspectSampleUseCase } from '../samples/inspect-sample.js'

export function makeInspectSampleUseCase(
  ...dependencies: ConstructorParameters<typeof InspectSampleUseCase>
) {
  return new InspectSampleUseCase(...dependencies)
}
