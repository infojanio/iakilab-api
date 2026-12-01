import { ArchiveSampleUseCase } from '../samples/archive-sample.js'

export function makeArchiveSampleUseCase(
  ...dependencies: ConstructorParameters<typeof ArchiveSampleUseCase>
) {
  return new ArchiveSampleUseCase(...dependencies)
}
