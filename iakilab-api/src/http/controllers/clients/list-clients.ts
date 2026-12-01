import type { FastifyRequest } from 'fastify'
import type { ListClientsUseCase } from '../../../use-cases/clients/list-clients.js'
import { scope } from '../request-scope.js'

export function listClients(service: ListClientsUseCase) {
  return (req: FastifyRequest) => service.execute(scope(req))
}
