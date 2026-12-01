import type { FastifyRequest } from 'fastify'
import type { UpdateClientUseCase } from '../../../use-cases/clients/update-client.js'
import { identifier, scope } from '../request-scope.js'
import { client } from './schemas.js'

export function updateClient(service: UpdateClientUseCase) {
  return (req: FastifyRequest) =>
    service.execute(scope(req), identifier(req), client.partial().parse(req.body))
}
