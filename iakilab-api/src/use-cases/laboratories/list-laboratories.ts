import type { Actor } from '../../domain.js'
import type { LaboratoriesRepository } from '../../repositories/prisma/Iprisma/laboratories-repository.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

export class ListLaboratoriesUseCase {
  constructor(private repository: Pick<LaboratoriesRepository, 'laboratories'>) {}

  execute(actor: Actor) {
    requirePlatformAdmin(actor)
    return this.repository.laboratories()
  }
}
