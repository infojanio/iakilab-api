import type { FastifyRequest } from 'fastify'
import type { GetMetricsUseCase } from '../../../use-cases/dashboard/get-metrics.js'
import { scope } from '../request-scope.js'

export function getMetrics(service: GetMetricsUseCase) {
  return (req: FastifyRequest) => service.execute(scope(req))
}
