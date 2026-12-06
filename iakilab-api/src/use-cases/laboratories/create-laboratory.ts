import { token } from '../../lib/crypto.js'
import { hashPassword } from '../../lib/password.js'
import type { SendFirstAccessUseCase } from '../users/send-first-access.js'
import type { Actor } from '../../domain.js'
import type {
  LaboratoryInput,
  InitialLaboratorySetup,
  LaboratoriesRepository,
} from '../../repositories/prisma/Iprisma/laboratories-repository.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

export class CreateLaboratoryUseCase {
  constructor(
    private repository: Pick<LaboratoriesRepository, 'createLaboratory'>,
    private firstAccess?: SendFirstAccessUseCase,
  ) {}

  async execute(actor: Actor, data: LaboratoryInput & {
    admin?: { name: string; email: string }
    subscription?: InitialLaboratorySetup['subscription']
  }) {
    requirePlatformAdmin(actor)
    const { admin, subscription, ...registration } = data
    const laboratory = await this.repository.createLaboratory(registration, actor.user.id, {
      admin: admin && { ...admin, passwordHash: await hashPassword(token()) },
      subscription,
    })
    if (registration.active === false || !laboratory.initialAdminId || !this.firstAccess) return laboratory
    return { ...laboratory, ...await this.firstAccess.execute(actor, laboratory.id, laboratory.initialAdminId) }
  }
}
