import { CreateUserUseCase } from '../users/create-user.js'

export function makeCreateUserUseCase(
  ...dependencies: ConstructorParameters<typeof CreateUserUseCase>
) {
  return new CreateUserUseCase(...dependencies)
}
