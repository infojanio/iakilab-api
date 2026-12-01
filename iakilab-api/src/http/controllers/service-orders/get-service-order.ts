import type { FastifyRequest } from 'fastify'
import type { GetServiceOrderUseCase } from '../../../use-cases/service-orders/get-service-order.js'
import { identifier, scope } from '../request-scope.js'

export function getServiceOrder(useCase: GetServiceOrderUseCase) {
  return (req: FastifyRequest) => useCase.execute(scope(req), identifier(req))
}
