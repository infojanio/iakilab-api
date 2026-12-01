import type { AuthService } from '../auth/auth-service.js'
import type { ClientsRepository } from '../../repositories/prisma/Iprisma/clients-repository.js'
import { requireRecord, type Scope } from '../laboratory/scope.js'

export class GetClientUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<ClientsRepository, 'client'>,
  ) {}

  async execute(scope: Scope, id: string) {
    return requireRecord(
      await this.repository.client(await this.auth.tenant(scope.actor, scope.laboratoryId), id),
    )
  }
}
