import type { FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { soilEntries } from '../../../use-cases/soil-analysis/calculate.js'
import type { ManageSoilAnalysisUseCase } from '../../../use-cases/soil-analysis/manage-soil-analysis.js'
import { identifier } from '../request-scope.js'

const version = z.number().int().positive()
const expected = z.object({ version, revision: version }).strict()
const changes = z.discriminatedUnion('action', [
  z.object({ action: z.literal('save'), expected: expected.nullable(), entries: soilEntries }).strict(),
  z.object({ action: z.enum(['submit', 'approve']), expected }).strict(),
  z.object({ action: z.literal('return'), expected, note: z.string().trim().min(1).max(2000) }).strict(),
])

export function soilAnalysis(service: ManageSoilAnalysisUseCase, action: 'get' | 'change' | 'preview' | 'pdf') {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const query = z.object({ laboratoryId: z.uuid().optional(), serviceOrderId: z.uuid().optional() }).strict().parse(request.query)
    const context = { actor: request.actor, laboratoryId: query.laboratoryId }
    const id = identifier(request)
    if (action === 'change') return service.execute(context, id, changes.parse(request.body), query.serviceOrderId)
    if (action === 'preview') return service.execute(context, id, {
      action, entries: z.object({ entries: soilEntries }).strict().parse(request.body).entries,
    }, query.serviceOrderId)
    if (action === 'pdf') {
      const { version } = z.object({ version: z.coerce.number().int().positive() }).parse(request.params)
      const pdf = await service.execute(context, id, { action, version }, query.serviceOrderId)
      return reply.header('Cache-Control', 'private, no-store').type('application/pdf').send(pdf)
    }
    return service.execute(context, id, { action }, query.serviceOrderId)
  }
}
