import type { FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { SaveSampleAnalysisUseCase } from '../../../use-cases/samples/save-sample-analysis.js'
import { identifier, scope } from '../request-scope.js'

const resultInput = z.object({ result: z.string().trim().min(1).max(10000) }).strict()

const analysis = resultInput.extend({ equipment: z.array(z.object({
  deviceId: z.uuid(), parameter: z.string().trim().min(1).max(500).optional(),
}).strict()).max(30).optional() })
const correction = resultInput.extend({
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
    const { result, equipment } = analysis.parse(request.body)
    return service.execute(context, id, result, undefined, equipment)
  }
}
