import type { AuthService } from '../auth/auth-service.js'
import type { SamplesRepository } from '../../repositories/prisma/Iprisma/samples-repository.js'
import { requireLaboratoryAdmin, requireRecord, type Scope } from '../laboratory/scope.js'

export class ArchiveSampleUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<SamplesRepository, 'updateSample'>,
  ) {}

  async execute(scope: Scope, id: string) {
    requireLaboratoryAdmin(scope)
    requireRecord(
      await this.repository.updateSample(
        await this.auth.tenant(scope.actor, scope.laboratoryId),
        id,
        {
          active: false,
        },
      ),
    )
  }
}
