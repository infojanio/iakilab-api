import type { FastifyRequest } from 'fastify'
import type { ListServiceOrdersUseCase } from '../../../use-cases/service-orders/list-service-orders.js'
import { scope } from '../request-scope.js'

export function listServiceOrders(useCase: ListServiceOrdersUseCase) {
  return (req: FastifyRequest) => useCase.execute(scope(req))
}
