import type { AuthService } from '../auth/auth-service.js'
import type { SamplesRepository } from '../../repositories/prisma/Iprisma/samples-repository.js'
import { requireRecord, type Scope } from '../laboratory/scope.js'

export class GetSampleUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<SamplesRepository, 'sample'>,
  ) {}

  async execute(scope: Scope, id: string) {
    return requireRecord(
      await this.repository.sample(await this.auth.tenant(scope.actor, scope.laboratoryId), id),
    )
  }
}
