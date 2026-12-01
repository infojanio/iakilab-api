import type { FastifyRequest } from 'fastify'
import type { ListSubscriptionsUseCase } from '../../../use-cases/subscriptions/list-subscriptions.js'

export function listSubscriptions(service: ListSubscriptionsUseCase) {
  return (req: FastifyRequest) => service.execute(req.actor)
}
