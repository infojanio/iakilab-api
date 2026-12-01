import { ListUsersUseCase } from '../users/list-users.js'

export function makeListUsersUseCase(
  ...dependencies: ConstructorParameters<typeof ListUsersUseCase>
) {
  return new ListUsersUseCase(...dependencies)
}
