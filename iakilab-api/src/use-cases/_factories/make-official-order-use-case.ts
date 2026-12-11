import { OfficialOrderUseCase } from '../service-orders/official-order.js'

export function makeOfficialOrderUseCase(...dependencies: ConstructorParameters<typeof OfficialOrderUseCase>) {
  return new OfficialOrderUseCase(...dependencies)
}
