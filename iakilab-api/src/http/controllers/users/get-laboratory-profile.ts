import type { FastifyRequest } from 'fastify'
import type { GetLaboratoryProfileUseCase } from '../../../use-cases/users/get-laboratory-profile.js'
import { requestedLaboratory } from '../request-scope.js'

export function getLaboratoryProfile(useCase: GetLaboratoryProfileUseCase) {
  return async (req: FastifyRequest) => useCase.execute(req.actor, requestedLaboratory(req.query))
}
