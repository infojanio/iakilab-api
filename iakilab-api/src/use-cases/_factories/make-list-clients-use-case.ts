import { ListClientsUseCase } from '../clients/list-clients.js'

export function makeListClientsUseCase(
  ...dependencies: ConstructorParameters<typeof ListClientsUseCase>
) {
  return new ListClientsUseCase(...dependencies)
}
