import type { Actor } from '../../domain.js'
import type { AuthRepository } from '../../repositories/prisma/Iprisma/auth-repository.js'
import type { AuthService } from '../auth/auth-service.js'

export class GetLaboratoryProfileUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<AuthRepository, 'laboratory'>,
  ) {}

  async execute(actor: Actor, requestedLaboratoryId?: string) {
    const laboratoryId = await this.auth.tenant(actor, requestedLaboratoryId)
    return this.repository.laboratory(laboratoryId)
  }
}
