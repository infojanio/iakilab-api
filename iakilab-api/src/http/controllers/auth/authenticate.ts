import type { FastifyRequest, FastifyReply } from 'fastify'
import { LaboratorySelectionRequired, type AuthenticateUseCase } from '../../../use-cases/auth/authenticate.js'
import type { SessionResponse } from './session-cookie.js'
import { email } from './credentials.js'
import { z } from 'zod'

export function authenticate(useCase: AuthenticateUseCase, send: SessionResponse) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const b = z
      .object({
        email,
        password: z
          .string()
          .min(1)
          .max(72)
          .refine((s) => Buffer.byteLength(s, 'utf8') <= 72),
        laboratoryId: z.string().uuid().optional(),
      })
      .strict()
      .parse(req.body)
    try {
      return send(reply, await useCase.execute(b.email, b.password, b.laboratoryId))
    } catch (error) {
      if (!(error instanceof LaboratorySelectionRequired)) throw error
      return reply.status(error.status).send({ code: error.code, message: error.code, laboratories: error.laboratories })
    }
  }
}
