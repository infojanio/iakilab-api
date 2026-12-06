import type { FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { ChangeSubscriptionUseCase } from '../../../use-cases/subscriptions/change-subscription.js'
import { date, id } from './schemas.js'

const params = z.object({ laboratoryId: id, id })
const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('renew'), startsAt: date.optional(), expiresAt: date }).strict(),
  z.object({ action: z.literal('switch'), planId: id, expiresAt: date }).strict(),
  z.object({ action: z.literal('adjustExpiry'), expiresAt: date }).strict(),
  z.object({ action: z.literal('cancel') }).strict(),
  z.object({ action: z.literal('reactivate') }).strict(),
])

export const changeSubscription = (service: ChangeSubscriptionUseCase) =>
  (req: FastifyRequest) => {
    const { laboratoryId, id } = params.parse(req.params)
    return service.execute(req.actor, laboratoryId, id, body.parse(req.body))
  }
