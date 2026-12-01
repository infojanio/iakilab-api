import { Prisma, type PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import type {
  SubscriptionsRepository,
  SubscriptionInput,
} from './Iprisma/subscriptions-repository.js'

export class PrismaSubscriptionsRepository implements SubscriptionsRepository {
  constructor(private db: PrismaClient) {}

  async createSubscription(data: SubscriptionInput) {
    try {
      return await this.db.$transaction(
        async (db) => {
          const lab = await db.laboratory.findUnique({
            where: { id: data.laboratoryId, active: true },
          })
          const plan = await db.plan.findUnique({ where: { id: data.planId, active: true } })
          if (!lab || !plan) throw new AppError(404, 'ACTIVE_LABORATORY_OR_PLAN_NOT_FOUND')
          const overlap = await db.subscription.findFirst({
            where: {
              laboratoryId: data.laboratoryId,
              status: 'ACTIVE',
              startsAt: { lt: data.expiresAt },
              expiresAt: { gt: data.startsAt },
            },
          })
          if (overlap) throw new AppError(409, 'SUBSCRIPTION_PERIOD_OVERLAP')
          return db.subscription.create({ data: { ...data, status: 'ACTIVE' } })
        },
        { isolationLevel: 'Serializable' },
      )
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034')
        throw new AppError(409, 'SUBSCRIPTION_CHANGED_CONCURRENTLY')
      throw error
    }
  }

  subscriptions() {
    return this.db.subscription.findMany({
      orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        laboratoryId: true,
        planId: true,
        status: true,
        startsAt: true,
        expiresAt: true,
      },
    })
  }
}
