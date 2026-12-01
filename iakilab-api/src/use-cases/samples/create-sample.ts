import type { AuthService } from '../auth/auth-service.js'
import { AppError } from '../../domain.js'
import type {
  CreateSampleData,
  SamplesRepository,
} from '../../repositories/prisma/Iprisma/samples-repository.js'
import { requireRecord, type Scope } from '../laboratory/scope.js'

export class CreateSampleUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<SamplesRepository, 'createSample'>,
  ) {}

  async execute(scope: Scope, data: CreateSampleData) {
    const laboratoryId = await this.auth.tenant(scope.actor, scope.laboratoryId)
    if ('status' in data && !['Aguardando recebimento', 'Recebida'].includes(data.status))
      throw new AppError(409, 'SAMPLE_STATUS_WORKFLOW_REQUIRED')
    return requireRecord(await this.repository.createSample(laboratoryId, data))
  }
}
