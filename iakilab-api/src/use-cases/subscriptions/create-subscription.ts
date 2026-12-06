import { AppError, type Actor } from '../../domain.js'
import type {
  SubscriptionInput,
  SubscriptionsRepository,
} from '../../repositories/prisma/Iprisma/subscriptions-repository.js'
import { requirePlatformAdmin } from '../platform/require-platform-admin.js'

export class CreateSubscriptionUseCase {
  constructor(private repository: Pick<SubscriptionsRepository, 'createSubscription'>) {}

  execute(actor: Actor, data: SubscriptionInput) {
    requirePlatformAdmin(actor)
    if (data.expiresAt <= data.startsAt) throw new AppError(400, 'INVALID_SUBSCRIPTION_PERIOD')
    return this.repository.createSubscription(data, actor.user.id)
  }
}
