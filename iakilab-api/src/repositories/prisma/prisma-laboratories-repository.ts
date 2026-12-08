import { subscriptionSituation } from './subscription-situation.js'
import { AppError } from '../../domain.js'
import { Prisma, type PrismaClient } from '@prisma/client'
import { auditSubscription, createSubscriptionPeriod } from './prisma-subscriptions-repository.js'
import type { InitialLaboratorySetup, LaboratoriesRepository, LaboratoryInput, LaboratoryUpdate } from './Iprisma/laboratories-repository.js'

export class PrismaLaboratoriesRepository implements LaboratoriesRepository {
  constructor(private db: PrismaClient) {}

  createLaboratory(data: LaboratoryInput, actorId: string, setup?: InitialLaboratorySetup) {
    if (!setup?.admin && !setup?.subscription) return this.db.laboratory.create({ data })
    return this.db.$transaction(async (db) => {
      const laboratory = await db.laboratory.create({ data })
      let initialAdminId: string | undefined
      if (setup.admin) {
        const admin = await db.user.create({
          data: {
            ...setup.admin, firstAccess: 'PENDING',
            memberships: { create: { laboratoryId: laboratory.id, role: 'ADMIN' } },
          },
          select: { id: true },
        })
        initialAdminId = admin.id
      }
      if (setup.subscription) {
        const period = await createSubscriptionPeriod(db, { ...setup.subscription, laboratoryId: laboratory.id })
        await auditSubscription(db, actorId, 'create', period)
      }
      return { ...laboratory, initialAdminId }
    })
  }

  async getDetail(id: string) {
    const lab = await this.db.laboratory.findUnique({
      where: { id },
      include: {
        memberships: {
          orderBy: [{ user: { name: 'asc' } }, { userId: 'asc' }],
          select: {
            role: true, active: true,
            user: { select: { id: true, name: true, email: true, active: true, firstAccess: true } },
          },
        },
        subscriptionEvents: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: {
            id: true, action: true, previous: true, next: true, createdAt: true,
            actor: { select: { name: true } },
          },
        },
        subscriptions: {
          orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
          include: { plan: { select: { id: true, name: true, maxUsers: true, durationDays: true } } },
        },
      },
    })
    if (!lab) throw new AppError(404, 'LABORATORY_NOT_FOUND')

    const now = new Date()
    const activeUsers = lab.memberships.filter((membership) => membership.active).length
    const subscriptions = lab.subscriptions.map((subscription) => ({
      ...subscription,
      situation: subscriptionSituation(subscription, now, { activeUsers, maxUsers: subscription.plan.maxUsers }),
    }))
    const current = subscriptions.find((subscription) => subscription.situation === 'CURRENT')
    const blocked = subscriptions.find((subscription) => subscription.situation === 'LIMIT_EXCEEDED')
    return {
      ...lab,
      stockEnabled: lab.stockEnabled ?? lab.id === process.env.STOCK_PILOT_LAB_ID,
      subscriptions,
      currentSubscriptionId: current?.id ?? null,
      usage: {
        activeUsers,
        exceedsLimit: blocked !== undefined,
        maxUsers: (current ?? blocked)?.plan.maxUsers ?? null,
      },
    }
  }

  async updateRegistration(id: string, data: LaboratoryUpdate) {
    try {
      const laboratory = await this.db.laboratory.update({ where: { id }, data })
      return {
        ...laboratory,
        stockEnabled: laboratory.stockEnabled ?? id === process.env.STOCK_PILOT_LAB_ID,
      }
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new AppError(404, 'LABORATORY_NOT_FOUND')
      }
      throw error
    }
  }

  async laboratories() {
    const rows = await this.db.laboratory.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      include: {
        _count: { select: { memberships: { where: { active: true } } } },
        subscriptions: {
          orderBy: [{ expiresAt: 'desc' }, { id: 'desc' }],
          include: { plan: { select: { maxUsers: true } } },
        },
      },
    })
    const now = new Date()
    return rows.map((lab) => {
      const current = lab.subscriptions.find((item) => subscriptionSituation(item, now) === 'CURRENT')
      const subscription = current ?? lab.subscriptions[0]
      return {
        id: lab.id,
        name: lab.name,
        document: lab.document ?? '',
        city: lab.city,
        phone: lab.phone,
        avatarUrl: lab.avatarUrl,
        responsible: '',
        active: lab.active,
        planId: subscription?.planId ?? '',
        subscriptionStatus: current?.plan.maxUsers != null && lab._count.memberships > current.plan.maxUsers ? 'LIMIT_EXCEEDED'
          : current ? (current.cancelAtPeriodEnd ? 'CANCELLATION_SCHEDULED' : 'ACTIVE')
          : subscription ? subscriptionSituation(subscription, now) : 'UNCONFIGURED',
      }
    })
  }
}
