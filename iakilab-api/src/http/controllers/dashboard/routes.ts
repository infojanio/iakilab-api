import type { FastifyInstance } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { makeLaboratoryUseCases } from '../../../use-cases/_factories/make-laboratory-use-cases.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'
import { getMetrics } from './get-metrics.js'

export async function dashboardRoutes(
  app: FastifyInstance,
  auth: AuthService,
  service: ReturnType<typeof makeLaboratoryUseCases>['dashboard'],
) {
  const secure = { preHandler: verifyJWT(auth) }
  app.get('/dashboard/metrics', secure, getMetrics(service.getMetrics))
}
