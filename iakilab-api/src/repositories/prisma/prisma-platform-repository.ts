import { Prisma, type PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import type { LaboratoryInput, LaboratoryUserInput, PlanInput, PlatformRepository, SubscriptionInput } from '../platform-repository.js'

export class PrismaPlatformRepository implements PlatformRepository {
  constructor(private db: PrismaClient) {}

  async createLaboratoryUser(input: LaboratoryUserInput & { passwordHash: string }) {
    const { name, email, passwordHash, laboratoryId, role } = input
    try {
      // Prisma rolls back the entire nested write if the active laboratory cannot be linked.
      const user = await this.db.user.create({
        data: {
          name, email, passwordHash,
          memberships: { create: { role, laboratory: { connect: { id: laboratoryId, active: true } } } },
        },
        select: { id: true, name: true, email: true },
      })
      return { ...user, laboratoryId, role }
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') throw new AppError(409, 'EMAIL_ALREADY_REGISTERED')
        if (['P2018', 'P2025', 'P2003'].includes(error.code))
          throw new AppError(404, 'ACTIVE_LABORATORY_NOT_FOUND')
      }
      throw error
    }
  }

  createLaboratory(data: LaboratoryInput) {
    return this.db.laboratory.create({ data })
  }

  async updateLaboratoryUser(id: string, input: LaboratoryUserInput & { passwordHash?: string }) {
    const { laboratoryId, role, ...data } = input
    try {
      return await this.db.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id, globalRole: 'USER', memberships: { some: { laboratoryId } } },
          data,
          select: { id: true, name: true, email: true },
        })
        await tx.laboratoryMembership.update({
          where: { laboratoryId_userId: { laboratoryId, userId: id } },
          data: { role },
        })
        if (data.passwordHash !== undefined) {
          const now = new Date()
          await tx.passwordReset.updateMany({ where: { userId: id, usedAt: null }, data: { usedAt: now } })
          await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: now } })
        }
        return { ...user, laboratoryId, role }
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') throw new AppError(409, 'EMAIL_ALREADY_REGISTERED')
        if (error.code === 'P2025') throw new AppError(404, 'LABORATORY_USER_NOT_FOUND')
      }
      throw error
    }
  }

  async deleteLaboratoryUser(id: string, laboratoryId: string) {
    await this.db.$transaction(async (tx) => {
      const result = await tx.user.updateMany({
        where: { id, globalRole: 'USER', memberships: { some: { laboratoryId } } },
        data: { active: false },
      })
      if (result.count === 0) throw new AppError(404, 'LABORATORY_USER_NOT_FOUND')

      // Preserve the account record for historical references and remove its access.
      const now = new Date()
      await tx.laboratoryMembership.deleteMany({ where: { userId: id } })
      await tx.passwordReset.updateMany({ where: { userId: id, usedAt: null }, data: { usedAt: now } })
      await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: now } })
    })
  }

  async savePlan(input: PlanInput, id?: string) {
    const data = {
      name: input.name, price: input.price, maxUsers: input.users, maxReports: input.reports,
      storageBytes: BigInt(input.storageGB) * 1_000_000_000n, active: input.active,
    }
    try {
      const plan = id ? await this.db.plan.update({ where: { id }, data }) : await this.db.plan.create({ data })
      return { id: plan.id }
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025')
        throw new AppError(404, 'PLAN_NOT_FOUND')
      throw error
    }
  }

  async createSubscription(data: SubscriptionInput) {
    try {
      return await this.db.$transaction(async db => {
        const lab = await db.laboratory.findUnique({ where: { id: data.laboratoryId, active: true } })
        const plan = await db.plan.findUnique({ where: { id: data.planId, active: true } })
        if (!lab || !plan) throw new AppError(404, 'ACTIVE_LABORATORY_OR_PLAN_NOT_FOUND')
        const overlap = await db.subscription.findFirst({ where: {
          laboratoryId: data.laboratoryId, status: 'ACTIVE',
          startsAt: { lt: data.expiresAt }, expiresAt: { gt: data.startsAt },
        } })
        if (overlap) throw new AppError(409, 'SUBSCRIPTION_PERIOD_OVERLAP')
        return db.subscription.create({ data: { ...data, status: 'ACTIVE' } })
      }, { isolationLevel: 'Serializable' })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034')
        throw new AppError(409, 'SUBSCRIPTION_CHANGED_CONCURRENTLY')
      throw error
    }
  }

  async laboratories() {
    const rows = await this.db.laboratory.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      include: { subscriptions: { orderBy: [{ expiresAt: 'desc' }, { id: 'desc' }], take: 1 } },
    })
    return rows.map(lab => {
      const subscription = lab.subscriptions[0]
      return {
        id: lab.id, name: lab.name, document: lab.document ?? '', responsible: '',
        active: lab.active, planId: subscription?.planId ?? '',
        subscriptionStatus: subscription?.status ?? 'UNCONFIGURED',
      }
    })
  }

  async plans() {
    const rows = await this.db.plan.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }] })
    return rows.map(plan => ({
      id: plan.id, name: plan.name, price: Number(plan.price), users: plan.maxUsers,
      reports: plan.maxReports, storageGB: Number(plan.storageBytes) / 1e9,
      features: [], active: plan.active,
    }))
  }

  subscriptions() {
    return this.db.subscription.findMany({
      orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
      select: { id: true, laboratoryId: true, planId: true, status: true, startsAt: true, expiresAt: true },
    })
  }
}
