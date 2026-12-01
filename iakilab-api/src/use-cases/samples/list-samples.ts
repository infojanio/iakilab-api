import type { AuthService } from '../auth/auth-service.js'
import type { SamplesRepository } from '../../repositories/prisma/Iprisma/samples-repository.js'
import { type Scope } from '../laboratory/scope.js'

export class ListSamplesUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<SamplesRepository, 'listSamples'>,
  ) {}

  async execute(scope: Scope) {
    return this.repository.listSamples(await this.auth.tenant(scope.actor, scope.laboratoryId))
  }
}
