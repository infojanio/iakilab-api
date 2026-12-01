import type { FastifyRequest } from 'fastify'
import type { ListUsersUseCase } from '../../../use-cases/users/list-users.js'
import { requestedLaboratory } from '../request-scope.js'

export function listUsers(useCase: ListUsersUseCase) {
  return async (req: FastifyRequest) => ({
    users: await useCase.execute(req.actor, requestedLaboratory(req.query)),
  })
}
