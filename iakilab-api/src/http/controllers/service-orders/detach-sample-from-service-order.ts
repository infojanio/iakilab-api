import type { FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { DetachSampleFromServiceOrderUseCase } from '../../../use-cases/service-orders/detach-sample-from-service-order.js'
import { scope } from '../request-scope.js'

const params = z.object({ id: z.string().uuid(), sampleId: z.string().uuid() })

export function detachSampleFromServiceOrder(useCase: DetachSampleFromServiceOrderUseCase) {
  return (req: FastifyRequest) => {
    const { id, sampleId } = params.parse(req.params)
    return useCase.execute(scope(req), id, sampleId)
  }
}
