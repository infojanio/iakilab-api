import type { AuthService } from '../auth/auth-service.js'
import type { SamplesRepository } from '../../repositories/prisma/Iprisma/samples-repository.js'
import { type Scope } from '../laboratory/scope.js'

import { advanceSample } from './advance-sample.js'

export class SaveSampleAnalysisUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<SamplesRepository, 'sample' | 'advanceSample'>,
  ) {}

  async execute(scope: Scope, id: string, result: string) {
    return advanceSample(this.auth, this.repository, scope, id, { action: 'result', result })
  }
}
