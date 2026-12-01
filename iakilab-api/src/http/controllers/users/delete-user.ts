import type { FastifyReply, FastifyRequest } from 'fastify'
import type { DeleteUserUseCase } from '../../../use-cases/users/delete-user.js'

import { userParams, laboratoryQuery } from './schemas.js'

export function deleteUser(service: DeleteUserUseCase) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = userParams.parse(req.params)
    const { laboratoryId } = laboratoryQuery.parse(req.query)
    await service.execute(req.actor, id, laboratoryId)
    return reply.code(204).send()
  }
}
