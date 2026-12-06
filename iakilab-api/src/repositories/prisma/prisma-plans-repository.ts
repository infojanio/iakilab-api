import { Prisma, type Plan, type PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import type { PlansRepository, PlanInput } from './Iprisma/plans-repository.js'

export class PrismaPlansRepository implements PlansRepository {
  constructor(private db: PrismaClient) {}

  async savePlan(input: PlanInput, id?: string) {
    const data = {
      name: input.name,
      price: new Prisma.Decimal(input.price),
      durationDays: input.durationDays,
      maxUsers: input.users,
      maxReports: input.reports,
      storageBytes: input.storageBytes === undefined
        ? BigInt(input.storageGB ?? 0) * 1_000_000_000n
        : input.storageBytes === null ? null : BigInt(input.storageBytes),
      active: input.active,
    }
    try {
      const plan = id
        ? await this.db.$transaction(async (db) => {
          const [existing] = await db.$queryRaw<{ maxUsers: number | null }[]>`
            SELECT "maxUsers" FROM "Plan" WHERE "id" = ${id}::uuid FOR UPDATE
          `
          if (!existing) throw new AppError(404, 'PLAN_NOT_FOUND')
          if (data.maxUsers !== null && (existing.maxUsers === null || data.maxUsers < existing.maxUsers)) {
            const overLimit = await db.$queryRaw<{ laboratoryId: string }[]>`
              SELECT m."laboratoryId" FROM "LaboratoryMembership" m
              WHERE m."active" AND EXISTS (
                SELECT FROM "Subscription" s
                WHERE s."laboratoryId" = m."laboratoryId" AND s."planId" = ${id}::uuid
                  AND s."status" = 'ACTIVE' AND s."expiresAt" > ${new Date()}
              )
              GROUP BY m."laboratoryId" HAVING COUNT(*) > ${data.maxUsers}
              LIMIT 1
            `
            if (overLimit.length) throw new AppError(409, 'LABORATORY_USER_LIMIT_REACHED')
          }
          return db.plan.update({ where: { id }, data })
        })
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
    return rows.map(planDto)
  }

  async plan(id: string) {
    const row = await this.db.plan.findUnique({ where: { id } })
    if (!row) throw new AppError(404, 'PLAN_NOT_FOUND')
    return planDto(row)
  }
}

function planDto(plan: Plan) {
  return {
    id: plan.id,
    name: plan.name,
    price: Number(plan.price),
    durationDays: plan.durationDays,
    users: plan.maxUsers,
    reports: plan.maxReports,
    storageBytes: plan.storageBytes?.toString() ?? null,
    storageGB: plan.storageBytes === null ? null : Number(plan.storageBytes) / 1e9,
    features: [],
    active: plan.active,
  }
}
