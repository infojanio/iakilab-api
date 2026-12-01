import type { FastifyRequest } from 'fastify'
import type { UpdateSampleUseCase } from '../../../use-cases/samples/update-sample.js'
import { identifier, scope } from '../request-scope.js'
import { sample } from './schemas.js'

export function updateSample(service: UpdateSampleUseCase) {
  return (req: FastifyRequest) =>
    service.execute(scope(req), identifier(req), sample.partial().parse(req.body))
}
