import { type Actor } from '../../domain.js'
import type { SubscriptionsRepository } from '../../repositories/prisma/Iprisma/subscriptions-repository.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

export class ListSubscriptionsUseCase {
  constructor(private repository: Pick<SubscriptionsRepository, 'subscriptions'>) {}

  execute(actor: Actor) {
    requirePlatformAdmin(actor)
    return this.repository.subscriptions()
  }
}
