import type { FastifyRequest } from 'fastify'
import type { AttachSampleToServiceOrderUseCase } from '../../../use-cases/service-orders/attach-sample-to-service-order.js'
import { identifier, scope } from '../request-scope.js'

import { attachment } from './schemas.js'

export function attachSampleToServiceOrder(useCase: AttachSampleToServiceOrderUseCase) {
  return (req: FastifyRequest) =>
    useCase.execute(scope(req), identifier(req), attachment.parse(req.body).id)
}
