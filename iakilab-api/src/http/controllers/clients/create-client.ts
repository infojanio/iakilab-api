import type { FastifyRequest, FastifyReply } from 'fastify'
import type { CreateClientUseCase } from '../../../use-cases/clients/create-client.js'
import { scope } from '../request-scope.js'
import { client } from './schemas.js'

export function createClient(service: CreateClientUseCase) {
  return async (req: FastifyRequest, reply: FastifyReply) =>
    reply.code(201).send(await service.execute(scope(req), client.parse(req.body)))
}
