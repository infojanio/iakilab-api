import type { FastifyRequest, FastifyReply } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import { newPassword } from './credentials.js'
import { z } from 'zod'

export function resetPassword(auth: AuthService) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const b = z
      .object({
        token: z.string().min(32).max(128),
        newPassword,
      })
      .strict()
      .parse(req.body)
    await auth.reset(b.token, b.newPassword)
    return reply.status(204).send()
  }
}
