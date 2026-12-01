import type { FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { StartRectificationUseCase } from '../../../use-cases/reports/start-rectification.js'
import { identifier, scope } from '../request-scope.js'

const body = z.object({ reason: z.string().trim().min(1).max(2000) }).strict()

export function startRectification(service: StartRectificationUseCase) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const draft = await service.execute(
      scope(request),
      identifier(request),
      body.parse(request.body).reason,
    )
    return reply.code(201).send(draft)
  }
}
