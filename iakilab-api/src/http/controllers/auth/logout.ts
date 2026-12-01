import type { FastifyRequest, FastifyReply } from 'fastify'
import type { LogoutUseCase } from '../../../use-cases/auth/logout.js'
import type { SessionCookie } from './session-cookie.js'

export function logout(useCase: LogoutUseCase, cookie: SessionCookie) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    if (req.cookies.iakilab_refresh) await useCase.execute(req.cookies.iakilab_refresh)
    reply.clearCookie('iakilab_refresh', cookie)
    return reply.status(204).send()
  }
}
