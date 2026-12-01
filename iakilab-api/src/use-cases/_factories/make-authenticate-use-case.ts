import { AuthenticateUseCase } from '../auth/authenticate.js'

export function makeAuthenticateUseCase(
  ...dependencies: ConstructorParameters<typeof AuthenticateUseCase>
) {
  return new AuthenticateUseCase(...dependencies)
}
