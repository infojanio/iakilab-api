import type { FastifyRequest, FastifyReply } from 'fastify'
import type { PreviewReportUseCase } from '../../../use-cases/reports/preview-report.js'
import { identifier, scope } from '../request-scope.js'

export function previewSavedReport(service: PreviewReportUseCase) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const bytes = await service.execute(scope(request), { id: identifier(request) })
    return reply.type('application/pdf').send(bytes)
  }
}
