import { DeleteUserUseCase } from '../users/delete-user.js'

export function makeDeleteUserUseCase(
  ...dependencies: ConstructorParameters<typeof DeleteUserUseCase>
) {
  return new DeleteUserUseCase(...dependencies)
}
