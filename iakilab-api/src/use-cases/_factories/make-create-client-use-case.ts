import { CreateClientUseCase } from '../clients/create-client.js'

export function makeCreateClientUseCase(
  ...dependencies: ConstructorParameters<typeof CreateClientUseCase>
) {
  return new CreateClientUseCase(...dependencies)
}
