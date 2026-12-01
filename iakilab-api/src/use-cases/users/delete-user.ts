import type { Actor } from '../../domain.js'
import type { UsersRepository } from '../../repositories/prisma/Iprisma/users-repository.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

export class DeleteUserUseCase {
  constructor(private repository: Pick<UsersRepository, 'deleteLaboratoryUser'>) {}

  async execute(actor: Actor, id: string, laboratoryId: string) {
    requirePlatformAdmin(actor)
    await this.repository.deleteLaboratoryUser(id, laboratoryId)
  }
}
