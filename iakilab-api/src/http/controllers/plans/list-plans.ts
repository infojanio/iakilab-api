import { z } from 'zod'
import { id } from './schemas.js'
import type { FastifyRequest } from 'fastify'
import type { ListPlansUseCase } from '../../../use-cases/plans/list-plans.js'

export function listPlans(service: ListPlansUseCase) {
  return (req: FastifyRequest) => service.execute(req.actor)
}

export function getPlan(service: ListPlansUseCase) {
  const params = z.object({ id })
  return (req: FastifyRequest) => service.execute(req.actor, params.parse(req.params).id)
}
