import type { AuthRepository } from '../../repositories/prisma/Iprisma/auth-repository.js'
import { AppError } from '../../domain.js'
import { token, digest } from '../../lib/crypto.js'

import type { RecoveryMailer } from './recovery-mailer.js'

export class ForgotPasswordUseCase {
  constructor(
    private repo: Pick<AuthRepository, 'findUserByEmail' | 'createReset'>,
    private mailer?: RecoveryMailer,
  ) {}

  async execute(email: string) {
    // Until a real delivery adapter is configured, fail equally for every email.
    if (!this.mailer) throw new AppError(503, 'RECOVERY_DELIVERY_NOT_CONFIGURED')
    const u = await this.repo.findUserByEmail(email)
    if (u?.active) {
      const raw = token()
      await this.repo.createReset(u.id, digest(raw), new Date(Date.now() + 15 * 60000))
      await this.mailer.sendRecovery(email, raw)
      return true
    }
    return false
  }
}
