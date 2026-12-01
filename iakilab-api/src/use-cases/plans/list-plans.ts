import type { Actor } from '../../domain.js'
import type { PlansRepository } from '../../repositories/prisma/Iprisma/plans-repository.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

export class ListPlansUseCase {
  constructor(private repository: Pick<PlansRepository, 'plans'>) {}

  execute(actor: Actor) {
    requirePlatformAdmin(actor)
    return this.repository.plans()
  }
}
