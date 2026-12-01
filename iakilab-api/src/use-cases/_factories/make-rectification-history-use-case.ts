import { RectificationHistoryUseCase } from '../reports/rectification-history.js'

export function makeRectificationHistoryUseCase(
  ...dependencies: ConstructorParameters<typeof RectificationHistoryUseCase>
) {
  return new RectificationHistoryUseCase(...dependencies)
}
