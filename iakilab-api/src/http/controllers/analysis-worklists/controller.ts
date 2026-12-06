import type { FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { AnalysisWorklistsUseCase } from '../../../use-cases/laboratory/analysis-worklists.js'
import { scope } from '../request-scope.js'

const filters = z.object({
  laboratoryId: z.uuid().optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  search: z.string().trim().max(150).optional(),
  stage: z.enum(['UNSTARTED', 'DRAFT', 'IN_REVIEW', 'RETURNED', 'APPROVED']).optional(),
  sampleId: z.uuid().optional(),
}).strict()

export function analysisAvailability(useCase: AnalysisWorklistsUseCase) {
  return (request: FastifyRequest) => useCase.execute(scope(request))
}

export function analysisWorklist(useCase: AnalysisWorklistsUseCase) {
  return (request: FastifyRequest) => {
    const { kind } = z.object({ kind: z.enum(['soil', 'pigments']) }).parse(request.params)
    const { laboratoryId, ...query } = filters.parse(request.query)
    return useCase.execute({ actor: request.actor, laboratoryId }, { kind: kind === 'soil' ? 'SOIL' : 'PIGMENTS', query })
  }
}
