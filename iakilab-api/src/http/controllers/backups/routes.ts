import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { AuthService } from '../../../use-cases/auth/auth-service.js'
import type { PlatformBackupUseCase } from '../../../use-cases/backups/platform-backup.js'
import { verifyJWT } from '../../middlewares/verify-jwt.js'

const path = '/platform/backup'

export async function backupRoutes(app: FastifyInstance, auth: AuthService, backup: PlatformBackupUseCase, maintenance: boolean) {
  if (maintenance) {
    const leases = new WeakMap<FastifyRequest, { running: boolean; closed: boolean; release: () => void }>()
    app.addHook('onRequest', async (request, reply) => {
      if (request.routeOptions.url === path || request.routeOptions.url === '/health') return
      const lease = { running: false, closed: false, release: backup.enter() }
      leases.set(request, lease)
      const close = () => {
        if (lease.closed) return
        lease.closed = true
        if (!lease.running) lease.release()
      }
      reply.raw.once('finish', close)
      reply.raw.once('close', close)
      reply.raw.once('error', close)
      if (reply.raw.destroyed) close()
    })

    // A desconexão do cliente não cancela uma transação já iniciada pelo controlador.
    app.addHook('onRoute', route => {
      if (route.url === path || route.url === '/health') return
      const handler = route.handler
      route.handler = async function (request, reply) {
        const lease = leases.get(request)
        if (!lease || lease.closed) return
        lease.running = true
        try {
          return await handler.call(this, request, reply)
        } finally {
          lease.running = false
          if (lease.closed) lease.release()
        }
      }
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
