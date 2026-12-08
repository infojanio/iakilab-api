import type { AuthService } from '../auth/auth-service.js'
import type { SamplesRepository } from '../../repositories/prisma/Iprisma/samples-repository.js'
import { requireLaboratoryAdmin, type Scope } from '../laboratory/scope.js'

import { advanceSample } from './advance-sample.js'

export class SaveSampleAnalysisUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<SamplesRepository, 'sample' | 'advanceSample'>,
  ) {}

  async execute(scope: Scope, id: string, result: string, correction?: { previous: string; reason: string }, equipment?: { deviceId: string; parameter?: string }[]) {
    if (correction) {
      requireLaboratoryAdmin(scope)
      return advanceSample(this.auth, this.repository, scope, id, {
        action: 'correct-result', result, ...correction,
        userId: scope.actor.user.id, userName: scope.actor.user.name,
      })
    }
    return advanceSample(this.auth, this.repository, scope, id, { action: 'result', result, equipment, analyst: { id: scope.actor.user.id, name: scope.actor.user.name } })
  }
}
