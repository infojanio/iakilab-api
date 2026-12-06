import type { FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { SaveSampleAnalysisUseCase } from '../../../use-cases/samples/save-sample-analysis.js'
import { identifier, scope } from '../request-scope.js'

const analysis = z.object({ result: z.string().trim().min(1).max(10000) }).strict()

const correction = analysis.extend({
  previous: z.string().min(1).max(10000),
  reason: z.string().trim().min(1).max(2000),
})

export function saveSampleAnalysis(service: SaveSampleAnalysisUseCase, action: 'record' | 'correct' = 'record') {
  return (request: FastifyRequest) => {
    const context = scope(request)
    const id = identifier(request)
    if (action === 'correct') {
      const { result, ...change } = correction.parse(request.body)
      return service.execute(context, id, result, change)
    }
    return service.execute(context, id, analysis.parse(request.body).result)
  }
}
