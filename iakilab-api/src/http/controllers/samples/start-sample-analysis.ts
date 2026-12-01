import type { FastifyRequest } from 'fastify'
import type { StartSampleAnalysisUseCase } from '../../../use-cases/samples/start-sample-analysis.js'
import { identifier, scope } from '../request-scope.js'

export function startSampleAnalysis(service: StartSampleAnalysisUseCase) {
  return (request: FastifyRequest) => service.execute(scope(request), identifier(request))
}
