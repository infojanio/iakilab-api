import type { FastifyInstance } from 'fastify'
import type { makeAuthServices } from '../../../use-cases/_factories/make-auth-services.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'
import { getLaboratoryProfile } from './get-laboratory-profile.js'
import { listUsers } from './list-users.js'
import { getProfile } from './get-profile.js'

import { verifyUserRole } from '../../middlewares/verify-user-role.js'
import type { makePlatformUseCases } from '../../../use-cases/_factories/make-platform-use-cases.js'
import { createUser } from './create-user.js'
import { updateUser } from './update-user.js'
import { deleteUser } from './delete-user.js'

export async function usersRoutes(
  app: FastifyInstance,
  authentication: ReturnType<typeof makeAuthServices>,
  users?: ReturnType<typeof makePlatformUseCases>['users'],
) {
  const secure = { preHandler: verifyJWT(authentication.auth) }
  app.get('/laboratories/me', secure, getLaboratoryProfile(authentication.getLaboratoryProfile))
  app.get('/users', secure, listUsers(authentication.listUsers))
  app.get('/users/me', secure, getProfile())
  if (users) {
    const platformOnly = { preHandler: [secure.preHandler, verifyUserRole('SUPER_ADMIN')] }
    app.post('/users', platformOnly, createUser(users.createUser))
    app.patch('/users/:id', platformOnly, updateUser(users.updateUser))
    app.delete('/users/:id', platformOnly, deleteUser(users.deleteUser))
  }
}
