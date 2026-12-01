import type { FastifyRequest } from 'fastify'
import type { GetSampleUseCase } from '../../../use-cases/samples/get-sample.js'
import { identifier, scope } from '../request-scope.js'

export function getSample(service: GetSampleUseCase) {
  return (req: FastifyRequest) => service.execute(scope(req), identifier(req))
}
