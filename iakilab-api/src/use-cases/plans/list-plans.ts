import type { Actor } from '../../domain.js'
import type { PlansRepository } from '../../repositories/prisma/Iprisma/plans-repository.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

export class ListPlansUseCase {
  constructor(private repository: Pick<PlansRepository, 'plans' | 'plan'>) {}

  execute(actor: Actor, id?: string) {
    requirePlatformAdmin(actor)
    return id ? this.repository.plan(id) : this.repository.plans()
  }
}
