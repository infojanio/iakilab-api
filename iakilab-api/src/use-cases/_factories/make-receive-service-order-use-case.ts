import { ReceiveServiceOrderUseCase } from '../service-orders/receive-service-order.js'

export function makeReceiveServiceOrderUseCase(...dependencies: ConstructorParameters<typeof ReceiveServiceOrderUseCase>) {
  return new ReceiveServiceOrderUseCase(...dependencies)
}
