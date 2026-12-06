import type { Actor } from '../../domain.js'
import type { MembershipInput, UsersRepository } from '../../repositories/prisma/Iprisma/users-repository.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

export class ManagePlatformMembershipUseCase {
  constructor(private repository: UsersRepository) {}

  execute(actor: Actor, laboratoryId: string, input: MembershipInput) {
    requirePlatformAdmin(actor)
    return this.repository.saveMembership(laboratoryId, input)
  }
}
