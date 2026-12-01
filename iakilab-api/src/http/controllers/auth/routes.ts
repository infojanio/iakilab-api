import type { FastifyInstance } from 'fastify'
import type { makeAuthServices } from '../../../use-cases/_factories/make-auth-services.js'
import type { Config } from '../../../config.js'
import { sessionCookie, sessionOptions, sessionResponse } from './session-cookie.js'
import { authenticate } from './authenticate.js'
import { refresh } from './refresh.js'
import { logout } from './logout.js'
import { forgotPassword } from './forgot-password.js'
import { resetPassword } from './reset-password.js'

export async function authRoutes(
  app: FastifyInstance,
  auth: ReturnType<typeof makeAuthServices>,
  config: Config,
) {
  const cookie = sessionCookie(config)
  const send = sessionResponse(cookie)
  const options = sessionOptions(config)
  app.post('/sessions', options, authenticate(auth.authenticate, send))
  const refreshOptions = { ...options, config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }
  app.post('/sessions/refresh', refreshOptions, refresh(auth.refresh, send))
  app.post('/sessions/logout', options, logout(auth.logout, cookie))
  app.post('/password/forgot', options, forgotPassword(auth.forgotPassword))
  app.post('/password/reset', options, resetPassword(auth.resetPassword))
}
