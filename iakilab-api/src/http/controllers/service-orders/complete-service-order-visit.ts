import type { FastifyRequest } from 'fastify'
import type { CompleteServiceOrderVisitUseCase } from '../../../use-cases/service-orders/complete-service-order-visit.js'
import { identifier, scope } from '../request-scope.js'

export function completeServiceOrderVisit(useCase: CompleteServiceOrderVisitUseCase) {
  return (req: FastifyRequest) => useCase.execute(scope(req), identifier(req))
}
