import type { FastifyInstance } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { makePlatformUseCases } from '../../../use-cases/_factories/make-platform-use-cases.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'
import { changeSubscription } from './change-subscription.js'
import { listSubscriptions } from './list-subscriptions.js'
import { createSubscription } from './create-subscription.js'

export async function subscriptionsRoutes(
  app: FastifyInstance,
  auth: AuthService,
  service: ReturnType<typeof makePlatformUseCases>['subscriptions'],
) {
  const secure = { preHandler: verifyJWT(auth) }
  app.get('/subscriptions', secure, listSubscriptions(service.listSubscriptions))
  app.post('/laboratories/:laboratoryId/subscriptions/:id/actions', secure, changeSubscription(service.changeSubscription))
  app.post('/subscriptions', secure, createSubscription(service.createSubscription))
}
