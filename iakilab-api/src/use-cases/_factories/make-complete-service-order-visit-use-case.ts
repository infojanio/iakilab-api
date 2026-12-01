import { CompleteServiceOrderVisitUseCase } from '../service-orders/complete-service-order-visit.js'

export function makeCompleteServiceOrderVisitUseCase(
  ...dependencies: ConstructorParameters<typeof CompleteServiceOrderVisitUseCase>
) {
  return new CompleteServiceOrderVisitUseCase(...dependencies)
}
