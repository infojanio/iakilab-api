import type { Actor } from '../../domain.js'
import type { SubscriptionChange, SubscriptionsRepository } from '../../repositories/prisma/Iprisma/subscriptions-repository.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

export class ChangeSubscriptionUseCase {
  constructor(private repository: SubscriptionsRepository) {}

  execute(actor: Actor, laboratoryId: string, id: string, change: SubscriptionChange) {
    requirePlatformAdmin(actor)
    return this.repository.changeSubscription(actor.user.id, laboratoryId, id, change)
  }
}
