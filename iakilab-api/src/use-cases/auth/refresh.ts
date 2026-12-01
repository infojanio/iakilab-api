import type { AuthRepository } from '../../repositories/prisma/Iprisma/auth-repository.js'
import { AppError } from '../../domain.js'
import { token, digest } from '../../lib/crypto.js'

import type { AuthService } from './auth-service.js'

export class RefreshUseCase {
  constructor(
    private auth: AuthService,
    private repo: Pick<AuthRepository, 'refreshSession' | 'rotateRefresh'>,
  ) {}

  async execute(refreshToken: string) {
    const oldHash = digest(refreshToken)
    const s = await this.repo.refreshSession(oldHash)
    if (!s) throw new AppError(401, 'INVALID_REFRESH_TOKEN')
    const actor = await this.auth.actor(s.id)
    const next = token()
    if (!(await this.repo.rotateRefresh(s.id, oldHash, digest(next), new Date())))
      throw new AppError(401, 'INVALID_REFRESH_TOKEN')
    return { actor, refreshToken: next }
  }
}
