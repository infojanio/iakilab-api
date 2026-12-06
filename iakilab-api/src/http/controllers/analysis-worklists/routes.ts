import type { FastifyInstance } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { AnalysisWorklistsUseCase } from '../../../use-cases/laboratory/analysis-worklists.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'
import { analysisAvailability, analysisWorklist } from './controller.js'

export async function analysisWorklistRoutes(app: FastifyInstance, auth: AuthService, useCase: AnalysisWorklistsUseCase) {
  const secure = { preHandler: verifyJWT(auth) }
  app.get('/analysis-worklists', secure, analysisAvailability(useCase))
  app.get('/analysis-worklists/:kind', secure, analysisWorklist(useCase))
}
