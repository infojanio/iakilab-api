import { AttachReportToServiceOrderUseCase } from '../service-orders/attach-report-to-service-order.js'

export function makeAttachReportToServiceOrderUseCase(
  ...dependencies: ConstructorParameters<typeof AttachReportToServiceOrderUseCase>
) {
  return new AttachReportToServiceOrderUseCase(...dependencies)
}
