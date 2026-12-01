import { ListPlansUseCase } from '../plans/list-plans.js'

export function makeListPlansUseCase(
  ...dependencies: ConstructorParameters<typeof ListPlansUseCase>
) {
  return new ListPlansUseCase(...dependencies)
}
