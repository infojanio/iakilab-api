import type { FastifyInstance } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { makePlatformUseCases } from '../../../use-cases/_factories/make-platform-use-cases.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'
import { listLaboratories } from './list-laboratories.js'
import { createLaboratory } from './create-laboratory.js'

export async function laboratoriesRoutes(
  app: FastifyInstance,
  auth: AuthService,
  service: ReturnType<typeof makePlatformUseCases>['laboratories'],
) {
  const secure = { preHandler: verifyJWT(auth) }
  app.get('/laboratories', secure, listLaboratories(service.listLaboratories))
  app.post('/laboratories', secure, createLaboratory(service.createLaboratory))
}
