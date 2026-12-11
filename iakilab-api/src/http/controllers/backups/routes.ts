import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { PlatformBackupUseCase } from '../../../use-cases/backups/platform-backup.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'

const path = '/platform/backup'

export async function backupRoutes(app: FastifyInstance, auth: AuthService, backup: PlatformBackupUseCase, maintenance: boolean) {
  if (maintenance) {
    const leases = new WeakMap<FastifyRequest, () => void>()
    app.addHook('onRequest', async request => {
      if (request.routeOptions.url === path || request.routeOptions.url === '/health') return
      leases.set(request, backup.enter())
    })
    app.addHook('onResponse', async request => {
      const release = leases.get(request)
      leases.delete(request)
      release?.()
    })
  }
  const secure = { preHandler: verifyJWT(auth) }
  app.get(path, secure, request => backup.execute(request.actor, 'status'))
  app.post(path, secure, async (request, reply) => {
    z.object({ confirmed: z.literal(true) }).strict().parse(request.body)
    const file = await backup.execute(request.actor, 'export')
    if (reply.raw.destroyed) { file.discard(); return reply }
    reply.raw.once('close', file.discard)
    return reply.type('application/octet-stream')
      .header('Content-Disposition', 'attachment; filename="' + file.name + '"')
      .header('Content-Length', file.size)
      .header('X-Iakilab-Backup-Sha256', file.sha256)
      .send(file.stream)
  })
}
