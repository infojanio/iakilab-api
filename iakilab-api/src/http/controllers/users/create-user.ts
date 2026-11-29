import type { FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { AppError } from '../../../domain.js'
import type { ManageLaboratoryUsers } from '../../../use-cases/users/manage-laboratory-users.js'
import { email, newPassword } from '../auth/credentials.js'
import { name } from '../laboratories/schemas.js'

const input = z.object({
  name,
  email,
  role: z.enum(['ADMIN', 'ANALISTA']),
  laboratoryId: z.string().uuid(),
  password: newPassword,
}).strict()

const userParams = z.object({ id: z.string().uuid() })
const laboratoryQuery = z.object({ laboratoryId: z.string().uuid() }).strict()

export function updateUser(service: ManageLaboratoryUsers) {
  const updateInput = input.partial({ password: true })
  return async (req: FastifyRequest) => {
    const { id } = userParams.parse(req.params)
    return service.update(req.actor, id, updateInput.parse(req.body))
  }
}

export function deleteUser(service: ManageLaboratoryUsers) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = userParams.parse(req.params)
    const { laboratoryId } = laboratoryQuery.parse(req.query)
    await service.delete(req.actor, id, laboratoryId)
    return reply.code(204).send()
  }
}

export function createUser(service: ManageLaboratoryUsers) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const result = input.safeParse(req.body)
    if (!result.success) {
      const field = result.error.issues[0]?.path[0]
      if (field === 'role') throw new AppError(400, 'INVALID_LABORATORY_ROLE')
      if (field === 'laboratoryId') throw new AppError(400, 'INVALID_LABORATORY_ID')
      throw result.error
    }
    return reply.code(201).send(await service.execute(req.actor, result.data))
  }
}
