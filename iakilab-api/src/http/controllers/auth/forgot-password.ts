import type { FastifyRequest, FastifyReply } from 'fastify'
import type { ForgotPasswordUseCase } from '../../../use-cases/auth/forgot-password.js'
import { email } from './credentials.js'
import { AppError } from '../../../domain.js'
import { z } from 'zod'

export function forgotPassword(useCase: ForgotPasswordUseCase) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const b = z.object({ email }).strict().parse(req.body)
    try {
      await useCase.execute(b.email)
    } catch (error) {
      if (!(error instanceof AppError) || error.code !== 'RECOVERY_DELIVERY_FAILED') throw error
      req.log.warn('RECOVERY_DELIVERY_FAILED')
    }
    return reply.status(202).send({ message: 'Se houver uma conta, as instruções serão enviadas.' })
  }
}
