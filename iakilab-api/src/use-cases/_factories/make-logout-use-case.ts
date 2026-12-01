import { LogoutUseCase } from '../auth/logout.js'

export function makeLogoutUseCase(...dependencies: ConstructorParameters<typeof LogoutUseCase>) {
  return new LogoutUseCase(...dependencies)
}
