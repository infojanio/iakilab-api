import { token } from '../../lib/crypto.js'
import type { SendFirstAccessUseCase } from './send-first-access.js'
import type { Actor } from '../../domain.js'
import { hashPassword } from '../../lib/password.js'
import type {
  LaboratoryUserInput,
  UsersRepository,
} from '../../repositories/prisma/Iprisma/users-repository.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

export class CreateUserUseCase {
  constructor(
    private repository: Pick<UsersRepository, 'createLaboratoryUser'>,
    private firstAccess?: SendFirstAccessUseCase,
  ) {}

  async execute(actor: Actor, input: LaboratoryUserInput & { password?: string }) {
    requirePlatformAdmin(actor)
    const { password, ...user } = input
    const created = await this.repository.createLaboratoryUser({
      ...user,
      passwordHash: await hashPassword(password ?? token()),
      firstAccess: password === undefined,
    })
    if (password !== undefined || !this.firstAccess) return created
    return { ...created, ...await this.firstAccess.execute(actor, created.laboratoryId, created.id) }
  }
}
