import { ListSamplesUseCase } from '../samples/list-samples.js'

export function makeListSamplesUseCase(
  ...dependencies: ConstructorParameters<typeof ListSamplesUseCase>
) {
  return new ListSamplesUseCase(...dependencies)
}
