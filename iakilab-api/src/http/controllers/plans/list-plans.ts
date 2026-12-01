import type { FastifyRequest } from 'fastify'
import type { ListPlansUseCase } from '../../../use-cases/plans/list-plans.js'

export function listPlans(service: ListPlansUseCase) {
  return (req: FastifyRequest) => service.execute(req.actor)
}
