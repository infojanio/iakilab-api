import { AttachSampleToServiceOrderUseCase } from '../service-orders/attach-sample-to-service-order.js'

export function makeAttachSampleToServiceOrderUseCase(
  ...dependencies: ConstructorParameters<typeof AttachSampleToServiceOrderUseCase>
) {
  return new AttachSampleToServiceOrderUseCase(...dependencies)
}
