import { ListSubscriptionsUseCase } from '../subscriptions/list-subscriptions.js'

export function makeListSubscriptionsUseCase(
  ...dependencies: ConstructorParameters<typeof ListSubscriptionsUseCase>
) {
  return new ListSubscriptionsUseCase(...dependencies)
}
