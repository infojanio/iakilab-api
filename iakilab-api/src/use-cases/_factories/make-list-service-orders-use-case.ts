import { ListServiceOrdersUseCase } from '../service-orders/list-service-orders.js'

export function makeListServiceOrdersUseCase(
  ...dependencies: ConstructorParameters<typeof ListServiceOrdersUseCase>
) {
  return new ListServiceOrdersUseCase(...dependencies)
}
