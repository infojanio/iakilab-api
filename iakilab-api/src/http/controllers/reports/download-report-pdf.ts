import type { FastifyRequest, FastifyReply } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { DownloadReportPdfUseCase } from '../../../use-cases/reports/download-report-pdf.js'
import { z } from 'zod'

export function downloadReportPdf(auth: AuthService, useCase: DownloadReportPdfUseCase) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params)
    const q = z
      .object({
        laboratoryId: z.string().uuid().optional(),
        variant: z.enum(['signed', 'original']).optional(),
      })
      .strict()
      .parse(req.query)
    const lab = await auth.tenant(req.actor, q.laboratoryId)
    const { fileId, bytes } = await useCase.execute(lab, id, q.variant)
    req.log.info({
      event: 'PDF_READ',
      userId: req.actor.user.id,
      laboratoryId: lab,
      reportId: id,
      fileId,
    })
    return reply
      .header('Cache-Control', 'private, no-store')
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Disposition', `inline; filename="laudo-${id}.pdf"`)
      .type('application/pdf')
      .send(bytes)
  }
}
