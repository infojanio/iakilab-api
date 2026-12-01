import type { FastifyRequest } from 'fastify'
import type { GetSignerStatusUseCase } from '../../../use-cases/reports/get-signer-status.js'
import { scope } from '../request-scope.js'

export function getSignerStatus(useCase: GetSignerStatusUseCase) {
  return (request: FastifyRequest) => useCase.execute(scope(request))
}
