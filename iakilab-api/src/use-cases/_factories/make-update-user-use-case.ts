import { UpdateUserUseCase } from '../users/update-user.js'

export function makeUpdateUserUseCase(
  ...dependencies: ConstructorParameters<typeof UpdateUserUseCase>
) {
  return new UpdateUserUseCase(...dependencies)
}
