import type { FastifyInstance } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { makeLaboratoryUseCases } from '../../../use-cases/_factories/make-laboratory-use-cases.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'
import { listClients } from './list-clients.js'
import { getClient } from './get-client.js'
import { createClient } from './create-client.js'
import { updateClient } from './update-client.js'
import { archiveClient } from './archive-client.js'

export async function clientsRoutes(
  app: FastifyInstance,
  auth: AuthService,
  service: ReturnType<typeof makeLaboratoryUseCases>['clients'],
) {
  const secure = { preHandler: verifyJWT(auth) }
  app.get('/clients', secure, listClients(service.listClients))
  app.get('/clients/:id', secure, getClient(service.getClient))
  app.post('/clients', secure, createClient(service.createClient))
  app.patch('/clients/:id', secure, updateClient(service.updateClient))
  app.delete('/clients/:id', secure, archiveClient(service.archiveClient))
}
