import { GetServiceOrderUseCase } from '../service-orders/get-service-order.js'

export function makeGetServiceOrderUseCase(
  ...dependencies: ConstructorParameters<typeof GetServiceOrderUseCase>
) {
  return new GetServiceOrderUseCase(...dependencies)
}
