import type { AuthRepository } from '../../repositories/prisma/Iprisma/auth-repository.js'
import { digest } from '../../lib/crypto.js'

export class LogoutUseCase {
  constructor(private repo: Pick<AuthRepository, 'refreshSession' | 'revokeSession'>) {}

  async execute(refreshToken: string) {
    const s = await this.repo.refreshSession(digest(refreshToken))
    if (s) await this.repo.revokeSession(s.id)
  }
}
