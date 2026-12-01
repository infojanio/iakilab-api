import type { AuthService } from '../auth/auth-service.js'
import type {
  ClientData,
  ClientsRepository,
} from '../../repositories/prisma/Iprisma/clients-repository.js'
import { requireLaboratoryAdmin, type Scope } from '../laboratory/scope.js'

export class CreateClientUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<ClientsRepository, 'createClient'>,
  ) {}

  async execute(scope: Scope, data: ClientData) {
    requireLaboratoryAdmin(scope)
    return this.repository.createClient(
      await this.auth.tenant(scope.actor, scope.laboratoryId),
      data,
    )
  }
}
