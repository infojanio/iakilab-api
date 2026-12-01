import type { AuthService } from '../auth/auth-service.js'
import { AppError } from '../../domain.js'
import type {
  SampleData,
  SamplesRepository,
} from '../../repositories/prisma/Iprisma/samples-repository.js'
import { requireRecord, type Scope } from '../laboratory/scope.js'

export class UpdateSampleUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<SamplesRepository, 'sample' | 'updateSample'>,
  ) {}

  async execute(scope: Scope, id: string, data: Partial<SampleData>) {
    const laboratoryId = await this.auth.tenant(scope.actor, scope.laboratoryId)
    const { status, ...fields } = data
    const current = requireRecord(await this.repository.sample(laboratoryId, id))
    if (status !== undefined && status !== current.status)
      throw new AppError(409, 'SAMPLE_STATUS_WORKFLOW_REQUIRED')
    if (!Object.keys(fields).length) return current
    return requireRecord(await this.repository.updateSample(laboratoryId, id, fields))
  }
}
