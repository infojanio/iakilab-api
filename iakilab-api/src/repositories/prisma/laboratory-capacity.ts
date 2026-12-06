import type { Prisma } from '@prisma/client'
import { AppError } from '../../domain.js'

export async function lockLaboratory(db: Prisma.TransactionClient, laboratoryId: string) {
  const [lab] = await db.$queryRaw<{ active: boolean }[]>`
    SELECT "active" FROM "Laboratory" WHERE "id" = ${laboratoryId}::uuid FOR UPDATE
  `
  if (!lab?.active) throw new AppError(404, 'ACTIVE_LABORATORY_NOT_FOUND')
}

export async function requireMemberCapacity(db: Prisma.TransactionClient, laboratoryId: string) {
  const plans = await db.$queryRaw<{ maxUsers: number | null }[]>`
    SELECT p."maxUsers" FROM "Plan" p
    WHERE EXISTS (
      SELECT FROM "Subscription" s
      WHERE s."planId" = p."id" AND s."laboratoryId" = ${laboratoryId}::uuid
        AND s."status" = 'ACTIVE' AND s."expiresAt" > ${new Date()}
    )
    ORDER BY p."id" FOR SHARE
  `
  const users = await db.laboratoryMembership.count({ where: { laboratoryId, active: true } })
  // Reserve capacity for scheduled periods so a plan can start at the agreed limit.
  if (plans.some((plan) => plan.maxUsers !== null && users >= plan.maxUsers)) {
    throw new AppError(409, 'LABORATORY_USER_LIMIT_REACHED')
  }
}
