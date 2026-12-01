import type { FastifyRequest } from 'fastify'
import type { ListLaboratoriesUseCase } from '../../../use-cases/laboratories/list-laboratories.js'

export function listLaboratories(service: ListLaboratoriesUseCase) {
  return (req: FastifyRequest) => service.execute(req.actor)
}
