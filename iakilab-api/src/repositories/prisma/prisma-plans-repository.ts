import { Prisma, type PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import type { PlansRepository, PlanInput } from './Iprisma/plans-repository.js'

export class PrismaPlansRepository implements PlansRepository {
  constructor(private db: PrismaClient) {}

  async savePlan(input: PlanInput, id?: string) {
    const data = {
      name: input.name,
      price: input.price,
      maxUsers: input.users,
      maxReports: input.reports,
      storageBytes: BigInt(input.storageGB) * 1_000_000_000n,
      active: input.active,
    }
    try {
      const plan = id
        ? await this.db.plan.update({ where: { id }, data })
        : await this.db.plan.create({ data })
      return { id: plan.id }
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025')
        throw new AppError(404, 'PLAN_NOT_FOUND')
      throw error
    }
  }

  async plans() {
    const rows = await this.db.plan.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }] })
    return rows.map((plan) => ({
      id: plan.id,
      name: plan.name,
      price: Number(plan.price),
      users: plan.maxUsers,
      reports: plan.maxReports,
      storageGB: Number(plan.storageBytes) / 1e9,
      features: [],
      active: plan.active,
    }))
  }
}
