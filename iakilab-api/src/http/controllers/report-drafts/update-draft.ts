import type { FastifyRequest } from 'fastify'
import type { UpdateDraftUseCase } from '../../../use-cases/reports/update-draft.js'
import { z } from 'zod'
import { reportDTO } from '../../../use-cases/reports/report-dto.js'
import { identifier, scope } from '../request-scope.js'
import { draft, draftData } from './schemas.js'

export function updateDraft(service: UpdateDraftUseCase) {
  return async (req: FastifyRequest) => {
    const body = z
      .object({ revision: z.number().int().min(1), draft })
      .strict()
      .parse(req.body)
    const updated = await service.execute(
      scope(req),
      identifier(req),
      body.revision,
      draftData(body.draft),
    )
    return reportDTO({ ...updated, versions: [] })
  }
}
