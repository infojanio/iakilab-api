import { DetachSampleFromServiceOrderUseCase } from '../service-orders/detach-sample-from-service-order.js'

export function makeDetachSampleFromServiceOrderUseCase(
  ...dependencies: ConstructorParameters<typeof DetachSampleFromServiceOrderUseCase>
) {
  return new DetachSampleFromServiceOrderUseCase(...dependencies)
}
