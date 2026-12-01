import type { FastifyRequest } from 'fastify'
import type { ListSamplesUseCase } from '../../../use-cases/samples/list-samples.js'
import { scope } from '../request-scope.js'

export function listSamples(service: ListSamplesUseCase) {
  return (req: FastifyRequest) => service.execute(scope(req))
}
