import type { Prisma, PrismaClient, Subscription } from '@prisma/client'
import { AppError } from '../../domain.js'
import { subscriptionSituation } from './subscription-situation.js'
import { lockLaboratory } from './laboratory-capacity.js'
import type {
  SubscriptionsRepository, SubscriptionInput, SubscriptionChange,
} from './Iprisma/subscriptions-repository.js'

function snapshot(period: Subscription) {
  return {
    id: period.id, planId: period.planId, status: period.status,
    startsAt: period.startsAt.toISOString(), expiresAt: period.expiresAt.toISOString(),
    cancelAtPeriodEnd: period.cancelAtPeriodEnd,
  }
}

export async function auditSubscription(
  db: Prisma.TransactionClient, actorId: string, action: string, next: Subscription, previous?: Subscription,
) {
  await db.subscriptionEvent.create({
    data: {
      laboratoryId: next.laboratoryId, actorId, action,
      previous: previous && snapshot(previous), next: snapshot(next),
    },
  })
  return next
}

export async function createSubscriptionPeriod(db: Prisma.TransactionClient, data: SubscriptionInput, allowInactivePlan = false) {
  if (data.expiresAt <= data.startsAt) throw new AppError(400, 'INVALID_SUBSCRIPTION_PERIOD')
  const [plan] = await db.$queryRaw<{ active: boolean; maxUsers: number | null }[]>`
    SELECT "active", "maxUsers" FROM "Plan" WHERE "id" = ${data.planId}::uuid FOR SHARE
  `
  if (!plan || (!plan.active && !allowInactivePlan)) throw new AppError(404, 'ACTIVE_LABORATORY_OR_PLAN_NOT_FOUND')
  const overlap = await db.subscription.findFirst({
    where: {
      laboratoryId: data.laboratoryId, status: 'ACTIVE',
      startsAt: { lt: data.expiresAt }, expiresAt: { gt: data.startsAt },
    },
  })
  if (overlap) throw new AppError(409, 'SUBSCRIPTION_PERIOD_OVERLAP')
  if (data.expiresAt > new Date()) {
    const users = await db.laboratoryMembership.count({ where: { laboratoryId: data.laboratoryId, active: true } })
    if (plan.maxUsers !== null && users > plan.maxUsers) throw new AppError(409, 'LABORATORY_USER_LIMIT_REACHED')
  }
  return db.subscription.create({ data: { ...data, status: 'ACTIVE' } })
}

export class PrismaSubscriptionsRepository implements SubscriptionsRepository {
  constructor(private db: PrismaClient) {}

  createSubscription(data: SubscriptionInput, actorId: string) {
    return this.db.$transaction(async (db) => {
      await lockLaboratory(db, data.laboratoryId)
      const next = await createSubscriptionPeriod(db, data)
      return auditSubscription(db, actorId, 'create', next)
    })
  }

  changeSubscription(actorId: string, laboratoryId: string, id: string, change: SubscriptionChange) {
    return this.db.$transaction(async (db) => {
      await lockLaboratory(db, laboratoryId)
      const period = await db.subscription.findUnique({ where: { id, laboratoryId } })
      if (!period) throw new AppError(404, 'SUBSCRIPTION_NOT_FOUND')
      const now = new Date()
      const situation = subscriptionSituation(period, now)
      const current = situation === 'CURRENT'

      if (change.action === 'adjustExpiry') {
        if (!current && situation !== 'SCHEDULED') throw new AppError(409, 'SUBSCRIPTION_NOT_CURRENT')
        if (change.expiresAt <= period.startsAt || change.expiresAt <= now) {
          throw new AppError(400, 'INVALID_SUBSCRIPTION_PERIOD')
        }
        if (change.expiresAt.getTime() === period.expiresAt.getTime()) return period
        const overlap = await db.subscription.findFirst({
          where: {
            id: { not: id }, laboratoryId, status: 'ACTIVE',
            startsAt: { lt: change.expiresAt }, expiresAt: { gt: period.startsAt },
          },
          select: { id: true },
        })
        if (overlap) throw new AppError(409, 'SUBSCRIPTION_PERIOD_OVERLAP')
        const next = await db.subscription.update({ where: { id }, data: { expiresAt: change.expiresAt } })
        return auditSubscription(db, actorId, change.action, next, period)
      }

      if (change.action === 'cancel' && situation === 'SCHEDULED') {
        const next = await db.subscription.update({ where: { id }, data: { status: 'CANCELED' } })
        return auditSubscription(db, actorId, change.action, next, period)
      }
      if (change.action === 'cancel' || change.action === 'reactivate') {
        if (!current) throw new AppError(409, 'SUBSCRIPTION_NOT_CURRENT')
        const cancelAtPeriodEnd = change.action === 'cancel'
        if (period.cancelAtPeriodEnd === cancelAtPeriodEnd) return period
        if (cancelAtPeriodEnd && await db.subscription.findFirst({
          where: { laboratoryId, status: 'ACTIVE', startsAt: { gte: period.expiresAt } },
        })) throw new AppError(409, 'SUBSCRIPTION_HAS_FUTURE_PERIOD')
        const next = await db.subscription.update({ where: { id }, data: { cancelAtPeriodEnd } })
        return auditSubscription(db, actorId, change.action, next, period)
      }

      if (change.action === 'switch') {
        if (!current) throw new AppError(409, 'SUBSCRIPTION_NOT_CURRENT')
        if (period.planId === change.planId) throw new AppError(400, 'SUBSCRIPTION_SAME_PLAN')
        if (change.expiresAt <= now) throw new AppError(400, 'INVALID_SUBSCRIPTION_PERIOD')

        const overlappingFuture = await db.subscription.findMany({
          where: { laboratoryId, status: 'ACTIVE', startsAt: { gt: now, lt: change.expiresAt } },
        })
        for (const future of overlappingFuture) {
          const canceled = await db.subscription.update({ where: { id: future.id }, data: { status: 'CANCELED' } })
          await auditSubscription(db, actorId, 'cancel', canceled, future)
        }

        await db.subscription.update({
          where: { id }, data: { expiresAt: now, cancelAtPeriodEnd: false },
        })
        const next = await createSubscriptionPeriod(db, {
          laboratoryId, planId: change.planId, startsAt: now, expiresAt: change.expiresAt,
        })
        return auditSubscription(db, actorId, change.action, next, period)
      }
      if (situation === 'SCHEDULED') {
        throw new AppError(409, 'SUBSCRIPTION_NOT_CURRENT')
      }
      if (current && period.cancelAtPeriodEnd) throw new AppError(409, 'SUBSCRIPTION_CANCELLATION_SCHEDULED')
      const startsAt = current ? period.expiresAt : change.startsAt
      if (!startsAt || (!current && startsAt < period.expiresAt && period.status === 'ACTIVE')) {
        throw new AppError(400, 'INVALID_SUBSCRIPTION_PERIOD')
      }
      const next = await createSubscriptionPeriod(db, { laboratoryId, planId: period.planId, startsAt, expiresAt: change.expiresAt }, current)
      return auditSubscription(db, actorId, change.action, next, period)
    })
  }

  async subscriptions() {
    const periods = await this.db.subscription.findMany({
      orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true, laboratoryId: true, planId: true, status: true,
        startsAt: true, expiresAt: true, cancelAtPeriodEnd: true,
        laboratory: { select: { _count: { select: { memberships: { where: { active: true } } } } } },
        plan: { select: { maxUsers: true } },
      },
    })
    const now = new Date()
    return periods.map(({ laboratory, plan, ...period }) => ({
      ...period,
      situation: subscriptionSituation(period, now, {
        activeUsers: laboratory._count.memberships, maxUsers: plan.maxUsers,
      }),
    }))
  }
}
