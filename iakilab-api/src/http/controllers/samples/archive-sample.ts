import type { FastifyRequest, FastifyReply } from 'fastify'
import type { ArchiveSampleUseCase } from '../../../use-cases/samples/archive-sample.js'
import { identifier, scope } from '../request-scope.js'

export function archiveSample(service: ArchiveSampleUseCase) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    await service.execute(scope(req), identifier(req))
    return reply.code(204).send()
  }
}
