import type { Actor } from '../../domain.js'
import { hashPassword } from '../../lib/password.js'
import type {
  LaboratoryUserInput,
  UsersRepository,
} from '../../repositories/prisma/Iprisma/users-repository.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

export class CreateUserUseCase {
  constructor(private repository: Pick<UsersRepository, 'createLaboratoryUser'>) {}

  async execute(actor: Actor, input: LaboratoryUserInput & { password: string }) {
    requirePlatformAdmin(actor)
    const { password, ...user } = input
    return this.repository.createLaboratoryUser({
      ...user,
      passwordHash: await hashPassword(password),
    })
  }
}
