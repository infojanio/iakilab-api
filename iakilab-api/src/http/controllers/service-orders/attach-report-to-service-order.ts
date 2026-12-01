import type { FastifyRequest } from 'fastify'
import type { AttachReportToServiceOrderUseCase } from '../../../use-cases/service-orders/attach-report-to-service-order.js'
import { identifier, scope } from '../request-scope.js'

import { attachment } from './schemas.js'

export function attachReportToServiceOrder(useCase: AttachReportToServiceOrderUseCase) {
  return (req: FastifyRequest) =>
    useCase.execute(scope(req), identifier(req), attachment.parse(req.body).id)
}
