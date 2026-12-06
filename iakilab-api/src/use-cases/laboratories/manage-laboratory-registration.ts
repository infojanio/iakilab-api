import type { Actor } from '../../domain.js'
import type {
  LaboratoriesRepository,
  LaboratoryUpdate,
} from '../../repositories/prisma/Iprisma/laboratories-repository.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

export class ManageLaboratoryRegistrationUseCase {
  constructor(private repository: LaboratoriesRepository) {}

  execute(actor: Actor, id: string, update?: LaboratoryUpdate) {
    requirePlatformAdmin(actor)
    return update
      ? this.repository.updateRegistration(id, update)
      : this.repository.getDetail(id)
  }
}
