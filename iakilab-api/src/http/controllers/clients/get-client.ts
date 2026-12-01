import type { FastifyRequest } from 'fastify'
import type { GetClientUseCase } from '../../../use-cases/clients/get-client.js'
import { identifier, scope } from '../request-scope.js'

export function getClient(service: GetClientUseCase) {
  return (req: FastifyRequest) => service.execute(scope(req), identifier(req))
}
