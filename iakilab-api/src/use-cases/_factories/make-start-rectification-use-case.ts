import { StartRectificationUseCase } from '../reports/start-rectification.js'

export function makeStartRectificationUseCase(
  ...dependencies: ConstructorParameters<typeof StartRectificationUseCase>
) {
  return new StartRectificationUseCase(...dependencies)
}
