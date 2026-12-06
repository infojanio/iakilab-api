import type { FastifyInstance } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { makePlatformUseCases } from '../../../use-cases/_factories/make-platform-use-cases.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'
import { getPlan, listPlans } from './list-plans.js'
import { createPlan } from './create-plan.js'
import { updatePlan } from './update-plan.js'

export async function plansRoutes(
  app: FastifyInstance,
  auth: AuthService,
  service: ReturnType<typeof makePlatformUseCases>['plans'],
) {
  const secure = { preHandler: verifyJWT(auth) }
  app.get('/plans', secure, listPlans(service.listPlans))
  app.get('/plans/:id', secure, getPlan(service.listPlans))
  app.post('/plans', secure, createPlan(service.createPlan))
  app.patch('/plans/:id', secure, updatePlan(service.updatePlan))
}
