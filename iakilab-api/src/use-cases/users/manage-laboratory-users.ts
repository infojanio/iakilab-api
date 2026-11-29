import type { Actor } from '../../domain.js'
import { hashPassword } from '../../lib/password.js'
import type { LaboratoryUserInput, PlatformRepository } from '../../repositories/platform-repository.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

export class ManageLaboratoryUsers {
  constructor(private repository: Pick<PlatformRepository, 'createLaboratoryUser' | 'updateLaboratoryUser' | 'deleteLaboratoryUser'>) {}

  async execute(actor: Actor, input: LaboratoryUserInput & { password: string }) {
    requirePlatformAdmin(actor)
    const { password, ...user } = input
    return this.repository.createLaboratoryUser({ ...user, passwordHash: await hashPassword(password) })
  }

  async update(actor: Actor, id: string, input: LaboratoryUserInput & { password?: string }) {
    requirePlatformAdmin(actor)
    const { password, ...user } = input
    const passwordHash = password === undefined ? undefined : await hashPassword(password)
    return this.repository.updateLaboratoryUser(id, { ...user, passwordHash })
  }

  async delete(actor: Actor, id: string, laboratoryId: string) {
    requirePlatformAdmin(actor)
    await this.repository.deleteLaboratoryUser(id, laboratoryId)
  }
}
