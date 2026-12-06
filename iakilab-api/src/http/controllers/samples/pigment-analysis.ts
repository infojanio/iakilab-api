import type { FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { pigmentEntries } from '../../../use-cases/pigment-analysis/calculate.js'
import type { ManagePigmentAnalysisUseCase } from '../../../use-cases/pigment-analysis/manage-pigment-analysis.js'
import { identifier, scope } from '../request-scope.js'

const version = z.number().int().positive()
const expected = z.object({ version, revision: version }).strict()
const change = z.discriminatedUnion('action', [
  z.object({ action: z.literal('save'), expected: expected.nullable(), entries: pigmentEntries }).strict(),
  z.object({ action: z.enum(['submit', 'approve']), expected }).strict(),
  z.object({ action: z.literal('return'), expected, note: z.string().trim().min(1).max(2000) }).strict(),
])
const batch = z.object({
  rows: z.array(z.object({ sampleId: z.uuid(), expected: expected.nullable(), entries: z.unknown() }).strict()).min(1).max(100),
}).strict()
const preview = z.object({ entries: pigmentEntries, mode: z.enum(['operational', 'spreadsheet']).optional() }).strict()

export function pigmentAnalysis(
  service: ManagePigmentAnalysisUseCase, action: 'get' | 'order' | 'preview' | 'change' | 'batch' | 'pdf',
) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const context = scope(request)
    const id = identifier(request)
    if (action === 'change') return service.execute(context, id, change.parse(request.body))
    if (action === 'preview') return service.execute(context, id, { action, ...preview.parse(request.body) })
    if (action === 'batch') return service.execute(context, id, { action, ...batch.parse(request.body) })
    if (action === 'pdf') {
      const { version } = z.object({ version: z.coerce.number().int().positive() }).parse(request.params)
      const pdf = await service.execute(context, id, { action, version })
      return reply.header('Cache-Control', 'private, no-store').type('application/pdf').send(pdf)
    }
    return service.execute(context, id, { action })
  }
}
