import type { FastifyRequest, FastifyReply } from 'fastify'
import type { ForgotPasswordUseCase } from '../../../use-cases/auth/forgot-password.js'
import { email } from './credentials.js'
import { z } from 'zod'

export function forgotPassword(useCase: ForgotPasswordUseCase) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const b = z.object({ email }).strict().parse(req.body)
    await useCase.execute(b.email)
    return reply.status(202).send({ message: 'Se houver uma conta, as instruções serão enviadas.' })
  }
}
