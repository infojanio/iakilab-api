import { RefreshUseCase } from '../auth/refresh.js'

export function makeRefreshUseCase(...dependencies: ConstructorParameters<typeof RefreshUseCase>) {
  return new RefreshUseCase(...dependencies)
}
