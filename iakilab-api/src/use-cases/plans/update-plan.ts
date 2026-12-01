import type { Actor } from '../../domain.js'
import type {
  PlanInput,
  PlansRepository,
} from '../../repositories/prisma/Iprisma/plans-repository.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

export class UpdatePlanUseCase {
  constructor(private repository: Pick<PlansRepository, 'savePlan'>) {}

  execute(actor: Actor, data: PlanInput, id: string) {
    requirePlatformAdmin(actor)
    return this.repository.savePlan(data, id)
  }
}
