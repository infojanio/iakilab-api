import type { FastifyRequest, FastifyReply } from 'fastify'
import type { ResetPasswordUseCase } from '../../../use-cases/auth/reset-password.js'
import { newPassword } from './credentials.js'
import { z } from 'zod'

export function resetPassword(useCase: ResetPasswordUseCase) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const b = z
      .object({
        token: z.string().min(32).max(128),
        newPassword,
      })
      .strict()
      .parse(req.body)
    await useCase.execute(b.token, b.newPassword)
    return reply.status(204).send()
  }
}
