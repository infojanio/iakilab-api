import type { FastifyRequest, FastifyReply } from 'fastify'
import type { ImportReportPdfUseCase } from '../../../use-cases/reports/import-report-pdf.js'
import { z } from 'zod'
import { reportDTO } from '../../../use-cases/reports/report-dto.js'
import { scope } from '../request-scope.js'
import { required, text } from './schemas.js'

import { readPdfUpload } from './report-pdf-upload.js'

export function importReportPdf(service: ImportReportPdfUseCase) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const context = scope(req)
    const { values, bytes } = await readPdfUpload(req)
    const { identification, customerName, notes } = z
      .object({
        identification: required,
        customerName: required,
        notes: text.default(''),
        reportKind: z.literal('PDF_UPLOAD').optional(),
      })
      .strict()
      .parse(values)
    const created = await service.execute(context, { identification, customerName, notes }, bytes)
    return reply.code(201).send(reportDTO({ ...created, versions: [] }))
  }
}
