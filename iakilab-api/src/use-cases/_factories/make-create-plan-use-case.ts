import { CreatePlanUseCase } from '../plans/create-plan.js'

export function makeCreatePlanUseCase(
  ...dependencies: ConstructorParameters<typeof CreatePlanUseCase>
) {
  return new CreatePlanUseCase(...dependencies)
}
