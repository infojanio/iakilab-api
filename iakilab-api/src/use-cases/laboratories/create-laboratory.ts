import type { Actor } from '../../domain.js'
import type {
  LaboratoryInput,
  LaboratoriesRepository,
} from '../../repositories/prisma/Iprisma/laboratories-repository.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

export class CreateLaboratoryUseCase {
  constructor(private repository: Pick<LaboratoriesRepository, 'createLaboratory'>) {}

  execute(actor: Actor, data: LaboratoryInput) {
    requirePlatformAdmin(actor)
    return this.repository.createLaboratory(data)
  }
}
