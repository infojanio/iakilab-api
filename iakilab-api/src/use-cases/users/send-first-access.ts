import type { Actor } from '../../domain.js'
import type { UsersRepository } from '../../repositories/prisma/Iprisma/users-repository.js'
import type { ForgotPasswordUseCase } from '../auth/forgot-password.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

export class SendFirstAccessUseCase {
  constructor(private repository: UsersRepository, private recovery?: ForgotPasswordUseCase) {}

  async execute(actor: Actor, laboratoryId: string, userId: string) {
    requirePlatformAdmin(actor)
    const { email } = await this.repository.firstAccessAccount(laboratoryId, userId)
    let state: 'SENT' | 'FAILED' = 'FAILED'
    try {
      if (await this.recovery?.execute(email)) state = 'SENT'
    } catch {
      // The account already exists. A delivery failure can be retried for that account.
    }
    await this.repository.recordFirstAccess(userId, state)
    return { firstAccess: state }
  }
}
