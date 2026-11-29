import type { FastifyInstance } from 'fastify'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'
import { getLaboratoryProfile } from './get-laboratory-profile.js'
import { listUsers } from './list-users.js'
import { getProfile } from './get-profile.js'

import { verifyUserRole } from '../../middlewares/verify-user-role.js'
import type { ManageLaboratoryUsers } from '../../../use-cases/users/manage-laboratory-users.js'
import { createUser, deleteUser, updateUser } from './create-user.js'

export async function usersRoutes(app: FastifyInstance, auth: AuthService, users?: ManageLaboratoryUsers) {
  const secure = { preHandler: verifyJWT(auth) }
  app.get('/laboratories/me', secure, getLaboratoryProfile(auth))
  app.get('/users', secure, listUsers(auth))
  app.get('/users/me', secure, getProfile())
  if (users) {
    const platformOnly = { preHandler: [secure.preHandler, verifyUserRole('SUPER_ADMIN')] }
    app.post('/users', platformOnly, createUser(users))
    app.patch('/users/:id', platformOnly, updateUser(users))
    app.delete('/users/:id', platformOnly, deleteUser(users))
  }
}
