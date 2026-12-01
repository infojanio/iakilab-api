import type { FastifyRequest, FastifyReply } from 'fastify'
import type { ArchiveClientUseCase } from '../../../use-cases/clients/archive-client.js'
import { identifier, scope } from '../request-scope.js'

export function archiveClient(service: ArchiveClientUseCase) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    await service.execute(scope(req), identifier(req))
    return reply.code(204).send()
  }
}
