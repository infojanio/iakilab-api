import type { AuthRepository } from '../../repositories/prisma/Iprisma/auth-repository.js'
import { AppError, type Actor } from '../../domain.js'

import type { AuthService } from '../auth/auth-service.js'

export class ListUsersUseCase {
  constructor(
    private auth: AuthService,
    private repo: Pick<AuthRepository, 'listMembers'>,
  ) {}

  async execute(actor: Actor, requested?: string) {
    if (actor.role === 'ANALISTA') throw new AppError(403, 'ROLE_NOT_ALLOWED')
    return this.repo.listMembers(await this.auth.tenant(actor, requested))
  }
}
