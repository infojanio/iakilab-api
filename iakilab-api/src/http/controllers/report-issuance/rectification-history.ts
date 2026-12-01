import type { FastifyRequest } from 'fastify'
import type { RectificationHistoryUseCase } from '../../../use-cases/reports/rectification-history.js'
import { identifier, scope } from '../request-scope.js'

export function rectificationHistory(service: RectificationHistoryUseCase) {
  return (request: FastifyRequest) => service.execute(scope(request), identifier(request))
}
