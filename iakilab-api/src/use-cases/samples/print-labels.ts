import type { AuthService } from '../auth/auth-service.js'
import type { SamplesRepository } from '../../repositories/prisma/Iprisma/samples-repository.js'
import { requireRecord, type Scope } from '../laboratory/scope.js'

export class PrintLabelsUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<SamplesRepository, 'sampleLabels'>,
  ) {}

  async execute(scope: Scope, ids: string[]) {
    const labels = await this.repository.sampleLabels(
      await this.auth.tenant(scope.actor, scope.laboratoryId),
      ids,
    )
    const byId = new Map(labels.map((label) => [label.id, label]))
    return ids.map((id) => requireRecord(byId.get(id) ?? null))
  }
}
