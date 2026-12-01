import type { FastifyRequest, FastifyReply } from 'fastify'
import type { CreateDraftUseCase } from '../../../use-cases/reports/create-draft.js'
import { reportDTO } from '../../../use-cases/reports/report-dto.js'
import { scope } from '../request-scope.js'
import { draftData } from './schemas.js'

export function createDraft(service: CreateDraftUseCase) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const created = await service.execute(scope(req), draftData(req.body))
    return reply.code(201).send(reportDTO({ ...created, versions: [] }))
  }
}
