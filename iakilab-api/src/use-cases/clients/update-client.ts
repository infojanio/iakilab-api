import type { AuthService } from '../auth/auth-service.js'
import type {
  ClientData,
  ClientsRepository,
} from '../../repositories/prisma/Iprisma/clients-repository.js'
import { requireLaboratoryAdmin, requireRecord, type Scope } from '../laboratory/scope.js'

export class UpdateClientUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<ClientsRepository, 'updateClient'>,
  ) {}

  async execute(scope: Scope, id: string, data: Partial<ClientData>) {
    requireLaboratoryAdmin(scope)
    return requireRecord(
      await this.repository.updateClient(
        await this.auth.tenant(scope.actor, scope.laboratoryId),
        id,
        data,
      ),
    )
  }
}
