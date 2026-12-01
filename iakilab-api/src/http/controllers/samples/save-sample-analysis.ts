import type { FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { SaveSampleAnalysisUseCase } from '../../../use-cases/samples/save-sample-analysis.js'
import { identifier, scope } from '../request-scope.js'

const analysis = z.object({ result: z.string().trim().min(1).max(10000) }).strict()

export function saveSampleAnalysis(service: SaveSampleAnalysisUseCase) {
  return (request: FastifyRequest) =>
    service.execute(scope(request), identifier(request), analysis.parse(request.body).result)
}
