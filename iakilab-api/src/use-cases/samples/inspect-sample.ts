import type { AuthService } from '../auth/auth-service.js'
import type {
  InspectionData,
  SamplesRepository,
} from '../../repositories/prisma/Iprisma/samples-repository.js'
import { type Scope } from '../laboratory/scope.js'

import { advanceSample } from './advance-sample.js'

export class InspectSampleUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<SamplesRepository, 'sample' | 'advanceSample'>,
  ) {}

  async execute(scope: Scope, id: string, inspection: InspectionData) {
    return advanceSample(this.auth, this.repository, scope, id, {
      action: 'receive',
      inspection,
      userId: scope.actor.user.id,
      userName: scope.actor.user.name,
    })
  }
}
