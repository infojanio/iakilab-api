import type { FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { PdfTemplateUseCase } from '../../../use-cases/reports/pdf-template.js'
import { scope } from '../request-scope.js'
import { draft } from './schemas.js'

const params = z.object({ kind: z.enum(['WATER', 'SOIL']) })
const template = draft.omit({ orderSource: true, fieldResults: true, receiptRemarks: true }).required({
  waterResults: true, soilParameters: true, soilSamples: true,
})

export function pdfTemplate(service: PdfTemplateUseCase) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const { kind } = params.parse(req.params)
    reply.header('Cache-Control', 'private, no-store')
    if (req.method === 'GET') return service.execute(scope(req), kind, { action: 'read' })
    if (req.method === 'DELETE') {
      await service.execute(scope(req), kind, { action: 'remove' })
    } else {
      const fields = template.extend({ reportKind: z.literal(kind) }).refine(data =>
        kind === 'WATER'
          ? data.waterResults.length > 0 && !data.soilParameters.length && !data.soilSamples.length
          : data.soilParameters.length > 0 && data.soilSamples.length > 0 && !data.waterResults.length,
      ).parse(req.body)
      await service.execute(scope(req), kind, { action: 'save', fields })
    }
    return reply.code(204).send()
  }
}
