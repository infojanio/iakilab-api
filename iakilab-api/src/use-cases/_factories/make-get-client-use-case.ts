import { GetClientUseCase } from '../clients/get-client.js'

export function makeGetClientUseCase(
  ...dependencies: ConstructorParameters<typeof GetClientUseCase>
) {
  return new GetClientUseCase(...dependencies)
}
