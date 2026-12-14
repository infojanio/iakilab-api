import { verifyUserRole } from '../../middlewares/verify-user-role.js'
import { exportLaboratoryReports } from './export-laboratory-reports.js'
import type { FastifyInstance } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { makePlatformUseCases } from '../../../use-cases/_factories/make-platform-use-cases.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'
import { getLaboratoryDetail, updateLaboratoryRegistration } from './manage-laboratory-registration.js'
import { sendFirstAccess } from './send-first-access.js'
import { saveMembership } from './save-membership.js'
import { listLaboratories } from './list-laboratories.js'
import { createLaboratory } from './create-laboratory.js'
import { laboratoryRegistrationBodyLimit } from './schemas.js'

export async function laboratoriesRoutes(
  app: FastifyInstance,
  auth: AuthService,
  service: ReturnType<typeof makePlatformUseCases>['laboratories'],
) {
  const secure = { preHandler: verifyJWT(auth) }
  app.get('/laboratories', secure, listLaboratories(service.listLaboratories))
  app.get('/laboratories/:id', secure, getLaboratoryDetail(service.registration))
  app.get('/laboratories/:id/reports.zip', {
    preHandler: [secure.preHandler, verifyUserRole('SUPER_ADMIN')],
    exposeHeadRoute: false,
    onSend: async (_request, reply, payload) => {
      reply.header('Cache-Control', 'private, no-store')
      return payload
    },
  }, exportLaboratoryReports(service.exportReports))
  const registration = { ...secure, bodyLimit: laboratoryRegistrationBodyLimit }
  app.patch('/laboratories/:id', registration, updateLaboratoryRegistration(service.registration))
  app.put('/laboratories/:id/memberships', secure, saveMembership(service.membership))
  app.post('/laboratories/:id/memberships/:userId/first-access', secure, sendFirstAccess(service.firstAccess))
  app.post('/laboratories', registration, createLaboratory(service.createLaboratory))
}
