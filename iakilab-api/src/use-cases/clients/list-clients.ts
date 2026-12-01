import type { AuthService } from '../auth/auth-service.js'
import type { ClientsRepository } from '../../repositories/prisma/Iprisma/clients-repository.js'
import { type Scope } from '../laboratory/scope.js'

export class ListClientsUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<ClientsRepository, 'listClients'>,
  ) {}

  async execute(scope: Scope) {
    return this.repository.listClients(await this.auth.tenant(scope.actor, scope.laboratoryId))
  }
}
