import type { AuthRepository } from '../../repositories/prisma/Iprisma/auth-repository.js'
import { AppError, forbidden, type Actor } from '../../domain.js'

export class AuthService {
  constructor(private repo: AuthRepository) {}

  async actor(sessionId: string): Promise<Actor> {
    const s = await this.repo.session(sessionId)
    if (!s || s.revokedAt || s.expiresAt <= new Date()) throw new AppError(401, 'SESSION_EXPIRED')
    const user = await this.repo.findUser(s.userId)
    if (!user?.active) throw new AppError(401, 'SESSION_EXPIRED')
    if (user.globalRole === 'SUPER_ADMIN') {
      const lab = s.laboratoryId ? await this.repo.laboratory(s.laboratoryId) : null
      if (s.laboratoryId && !lab?.active) throw forbidden()
      return {
        sessionId,
        user,
        laboratoryId: s.laboratoryId,
        role: 'SUPER_ADMIN',
        laboratoryName: lab?.name,
      }
    }
    const m = (await this.repo.memberships(user.id)).find(
      (m) => m.laboratoryId === s.laboratoryId && m.active && m.laboratory.active,
    )
    if (!m) throw forbidden()
    return {
      sessionId,
      user,
      laboratoryId: m.laboratoryId,
      role: m.role,
      laboratoryName: m.laboratory.name,
    }
  }

  async stockEnabled(laboratoryId: string, pilotId?: string) {
    const laboratory = await this.repo.laboratory(laboratoryId)
    return laboratory?.stockEnabled ?? laboratoryId === pilotId
  }

  async tenant(actor: Actor, requested?: string) {
    const id = requested ?? actor.laboratoryId
    if (!id) throw new AppError(400, 'LABORATORY_REQUIRED')
    if (actor.role !== 'SUPER_ADMIN' && id !== actor.laboratoryId) throw forbidden()
    if (!(await this.repo.laboratory(id))?.active) throw forbidden()
    return id
  }
}
