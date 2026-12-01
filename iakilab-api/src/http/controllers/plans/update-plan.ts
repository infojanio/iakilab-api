import type { FastifyRequest } from 'fastify'
import type { UpdatePlanUseCase } from '../../../use-cases/plans/update-plan.js'
import { z } from 'zod'
import { id, plan } from './schemas.js'

export function updatePlan(service: UpdatePlanUseCase) {
  return (req: FastifyRequest) =>
    service.execute(req.actor, plan.parse(req.body), z.object({ id }).parse(req.params).id)
}
