import { ChangeSubscriptionUseCase } from '../subscriptions/change-subscription.js'

export function makeChangeSubscriptionUseCase(
  ...dependencies: ConstructorParameters<typeof ChangeSubscriptionUseCase>
) {
  return new ChangeSubscriptionUseCase(...dependencies)
}
