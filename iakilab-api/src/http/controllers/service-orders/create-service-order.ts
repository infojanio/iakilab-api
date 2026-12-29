import type { FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import type { CreateServiceOrderUseCase } from '../../../use-cases/service-orders/create-service-order.js'
import { scope } from '../request-scope.js'

const required = z.string().trim().min(1).max(200)
const legacy = z.object({ number: required }).strict()
const intake = legacy.extend({
  number: required.optional(),
  clientId: z.string().uuid().optional(),
  internalUnit: required.optional(),
  contractedPackageId:z.uuid().optional(),
  requestedService: required,
  sampleOrigin: z.enum(['OWN_COLLECTION', 'EXTERNAL_DELIVERY']),
  deliveryDueDate: z.iso.date().transform((value) => new Date(value)).optional(),
}).refine(({ clientId, internalUnit }) => Boolean(clientId) !== Boolean(internalUnit))

const create = z.union([intake, legacy])

export function createServiceOrder(useCase: CreateServiceOrderUseCase) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const order = await useCase.execute(scope(req), create.parse(req.body))
    return reply.code(201).send(order)
  }
}
