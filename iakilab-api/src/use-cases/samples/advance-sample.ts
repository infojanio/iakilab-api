import type { AuthService } from '../auth/auth-service.js'
import { AppError } from '../../domain.js'
import type {
  SampleWorkflow,
  SamplesRepository,
} from '../../repositories/prisma/Iprisma/samples-repository.js'
import { requireRecord, type Scope } from '../laboratory/scope.js'

export async function advanceSample(
  auth: AuthService,
  repository: Pick<SamplesRepository, 'sample' | 'advanceSample'>,
  scope: Scope,
  id: string,
  change: SampleWorkflow,
) {
  const laboratoryId = await auth.tenant(scope.actor, scope.laboratoryId)
  const current = requireRecord(await repository.sample(laboratoryId, id))
  if (change.action !== 'receive') {
    if (current.inspectionDecision === 'REJECTED') throw new AppError(409, 'SAMPLE_REJECTED')
    if (!current.inspectionDecision) throw new AppError(409, 'SAMPLE_INSPECTION_REQUIRED')
  }
  if (!(await repository.advanceSample(laboratoryId, id, change)))
    throw new AppError(
      409,
      change.action === 'receive' ? 'SAMPLE_ALREADY_INSPECTED' : 'SAMPLE_ANALYSIS_STATE_CONFLICT',
    )
  return requireRecord(await repository.sample(laboratoryId, id))
}
