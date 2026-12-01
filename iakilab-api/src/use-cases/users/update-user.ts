import type { Actor } from '../../domain.js'
import { hashPassword } from '../../lib/password.js'
import type {
  LaboratoryUserInput,
  UsersRepository,
} from '../../repositories/prisma/Iprisma/users-repository.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

export class UpdateUserUseCase {
  constructor(private repository: Pick<UsersRepository, 'updateLaboratoryUser'>) {}

  async execute(actor: Actor, id: string, input: LaboratoryUserInput & { password?: string }) {
    requirePlatformAdmin(actor)
    const { password, ...user } = input
    const passwordHash = password === undefined ? undefined : await hashPassword(password)
    return this.repository.updateLaboratoryUser(id, { ...user, passwordHash })
  }
}
