import type { FastifyRequest } from 'fastify'
import type { UpdateUserUseCase } from '../../../use-cases/users/update-user.js'

import { input, userParams } from './schemas.js'

export function updateUser(service: UpdateUserUseCase) {
  const updateInput = input.partial({ password: true })
  return async (req: FastifyRequest) => {
    const { id } = userParams.parse(req.params)
    return service.execute(req.actor, id, updateInput.parse(req.body))
  }
}
