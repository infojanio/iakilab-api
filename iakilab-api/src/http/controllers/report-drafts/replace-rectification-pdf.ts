import type { FastifyRequest } from 'fastify'
import type { ReplaceRectificationPdfUseCase } from '../../../use-cases/reports/replace-rectification-pdf.js'
import { z } from 'zod'
import { reportDTO } from '../../../use-cases/reports/report-dto.js'
import { identifier, scope } from '../request-scope.js'

import { readPdfUpload } from './report-pdf-upload.js'

export function replaceRectificationPdf(service: ReplaceRectificationPdfUseCase) {
  return async (request: FastifyRequest) => {
    const context = scope(request)
    const id = identifier(request)
    const { values, bytes } = await readPdfUpload(request)
    const { revision } = z
      .object({ revision: z.coerce.number().int().min(1) })
      .strict()
      .parse(values)
    return reportDTO(await service.execute(context, id, revision, bytes))
  }
}
