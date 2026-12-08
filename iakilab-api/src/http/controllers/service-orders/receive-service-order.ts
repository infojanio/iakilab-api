import type { FastifyRequest } from 'fastify'
import { z } from 'zod'
import { boxReceipt } from '../../../lib/field-record-input.js'
import type { ReceiveServiceOrderUseCase } from '../../../use-cases/service-orders/receive-service-order.js'
import { identifier, scope } from '../request-scope.js'
import { inspection } from '../samples/inspect-sample.js'

const input = z.object({
  boxes: z.array(z.object({ routeId: z.uuid(), receipt: boxReceipt }).strict()),
  samples: z.array(z.object({ sampleId: z.uuid(), inspection }).strict()),
  close: z.boolean(),
}).strict()

export function receiveServiceOrder(service: ReceiveServiceOrderUseCase) {
  return (request: FastifyRequest) => service.execute(scope(request), identifier(request), input.parse(request.body))
}

const confirmation = z.object({
  checkpoint: z.enum(['planning', 'printing']),
  routeIds: z.array(z.uuid()).min(1).refine(ids => new Set(ids).size === ids.length),
}).strict()

export function confirmOrderCollection(service: ReceiveServiceOrderUseCase) {
  return (request: FastifyRequest) => service.execute(scope(request), identifier(request), confirmation.parse(request.body))
}
