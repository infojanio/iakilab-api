import { UpdatePlanUseCase } from '../plans/update-plan.js'

export function makeUpdatePlanUseCase(
  ...dependencies: ConstructorParameters<typeof UpdatePlanUseCase>
) {
  return new UpdatePlanUseCase(...dependencies)
}
