import { UpdateClientUseCase } from '../clients/update-client.js'

export function makeUpdateClientUseCase(
  ...dependencies: ConstructorParameters<typeof UpdateClientUseCase>
) {
  return new UpdateClientUseCase(...dependencies)
}
