import { CreateSubscriptionUseCase } from '../subscriptions/create-subscription.js'

export function makeCreateSubscriptionUseCase(
  ...dependencies: ConstructorParameters<typeof CreateSubscriptionUseCase>
) {
  return new CreateSubscriptionUseCase(...dependencies)
}
