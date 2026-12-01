import type { FastifyRequest, FastifyReply } from 'fastify'
import type { PreviewReportUseCase } from '../../../use-cases/reports/preview-report.js'
import { scope } from '../request-scope.js'
import { draftData } from './schemas.js'

export function previewDraft(service: PreviewReportUseCase) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const bytes = await service.execute(scope(request), {
      draft: draftData(request.body, 'preview'),
    })
    return reply.type('application/pdf').send(bytes)
  }
}
