import type { FastifyReply, FastifyRequest } from 'fastify'
import { AppError } from '../../../domain.js'
import type { CreateUserUseCase } from '../../../use-cases/users/create-user.js'

import { input } from './schemas.js'

export function createUser(service: CreateUserUseCase) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const result = input.partial({ password: true }).safeParse(req.body)
    if (!result.success) {
      const field = result.error.issues[0]?.path[0]
      if (field === 'role') throw new AppError(400, 'INVALID_LABORATORY_ROLE')
      if (field === 'laboratoryId') throw new AppError(400, 'INVALID_LABORATORY_ID')
      throw result.error
    }
    return reply.code(201).send(await service.execute(req.actor, result.data))
  }
}
