import type { FastifyRequest, FastifyReply } from 'fastify'
import type { CreatePlanUseCase } from '../../../use-cases/plans/create-plan.js'
import { plan } from './schemas.js'

export function createPlan(service: CreatePlanUseCase) {
  return async (req: FastifyRequest, reply: FastifyReply) =>
    reply.code(201).send(await service.execute(req.actor, plan.parse(req.body)))
}
