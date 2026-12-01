import { ArchiveClientUseCase } from '../clients/archive-client.js'

export function makeArchiveClientUseCase(
  ...dependencies: ConstructorParameters<typeof ArchiveClientUseCase>
) {
  return new ArchiveClientUseCase(...dependencies)
}
