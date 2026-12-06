import type { FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { SendFirstAccessUseCase } from '../../../use-cases/users/send-first-access.js'

const params = z.object({ id: z.string().uuid(), userId: z.string().uuid() })

export const sendFirstAccess = (service: SendFirstAccessUseCase) => (req: FastifyRequest) => {
  const { id, userId } = params.parse(req.params)
  return service.execute(req.actor, id, userId)
}
