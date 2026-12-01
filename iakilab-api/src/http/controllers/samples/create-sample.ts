import type { FastifyRequest, FastifyReply } from 'fastify'
import type { CreateSampleUseCase } from '../../../use-cases/samples/create-sample.js'
import { scope } from '../request-scope.js'
import { createSampleInput } from './schemas.js'

export function createSample(service: CreateSampleUseCase) {
  return async (req: FastifyRequest, reply: FastifyReply) =>
    reply.code(201).send(await service.execute(scope(req), createSampleInput.parse(req.body)))
}
