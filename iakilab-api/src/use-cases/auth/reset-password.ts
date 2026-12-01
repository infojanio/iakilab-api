import type { AuthRepository } from '../../repositories/prisma/Iprisma/auth-repository.js'
import { AppError } from '../../domain.js'
import { digest } from '../../lib/crypto.js'
import { hashPassword } from '../../lib/password.js'

export class ResetPasswordUseCase {
  constructor(private repo: Pick<AuthRepository, 'consumeReset'>) {}

  async execute(raw: string, password: string) {
    if (!(await this.repo.consumeReset(digest(raw), await hashPassword(password), new Date())))
      throw new AppError(400, 'INVALID_RESET_TOKEN')
  }
}
