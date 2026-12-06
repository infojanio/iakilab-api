import { Prisma, type PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import { lockLaboratory, requireMemberCapacity } from './laboratory-capacity.js'
import type { UsersRepository, LaboratoryUserInput, MembershipInput } from './Iprisma/users-repository.js'

export class PrismaUsersRepository implements UsersRepository {
  constructor(private db: PrismaClient) {}

  async firstAccessAccount(laboratoryId: string, userId: string) {
    const user = await this.db.user.findFirst({
      where: {
        id: userId, active: true, globalRole: 'USER', firstAccess: { not: null },
        memberships: { some: { laboratoryId, active: true, laboratory: { active: true } } },
      },
      select: { email: true },
    })
    if (!user) throw new AppError(404, 'FIRST_ACCESS_ACCOUNT_NOT_FOUND')
    return user
  }

  async recordFirstAccess(userId: string, state: 'SENT' | 'FAILED') {
    await this.db.user.updateMany({
      where: { id: userId, firstAccess: { not: null } },
      data: { firstAccess: state },
    })
  }

  saveMembership(laboratoryId: string, input: MembershipInput) {
    return this.db.$transaction(async (db) => {
      await lockLaboratory(db, laboratoryId)
      const user = await db.user.findUnique({
        where: { email: input.email, globalRole: 'USER', active: true },
        select: { id: true },
      })
      if (!user) throw new AppError(404, 'ACTIVE_USER_NOT_FOUND')
      const key = { laboratoryId, userId: user.id }
      const where = { laboratoryId_userId: key }
      const existing = await db.laboratoryMembership.findUnique({ where })
      if (!existing && !input.active) throw new AppError(404, 'LABORATORY_USER_NOT_FOUND')
      if (input.active && !existing?.active) await requireMemberCapacity(db, laboratoryId)
      const data = { role: input.role, active: input.active }
      const membership = await db.laboratoryMembership.upsert({
        where, create: { ...key, ...data }, update: data,
      })
      if (!input.active) {
        await db.session.updateMany({
          where: { ...key, revokedAt: null },
          data: { revokedAt: new Date() },
        })
      }
      return membership
    })
  }

  async createLaboratoryUser(input: LaboratoryUserInput & { passwordHash: string; firstAccess?: boolean }) {
    const { name, email, passwordHash, laboratoryId, role } = input
    try {
      const user = await this.db.$transaction(async (db) => {
        await lockLaboratory(db, laboratoryId)
        await requireMemberCapacity(db, laboratoryId)
        return db.user.create({
          data: {
            name,
            email,
            passwordHash,
            firstAccess: input.firstAccess ? 'PENDING' : undefined,
            memberships: {
              create: { role, laboratory: { connect: { id: laboratoryId, active: true } } },
            },
          },
          select: { id: true, name: true, email: true },
        })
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

  async updateLaboratoryUser(id: string, input: LaboratoryUserInput & { passwordHash?: string }) {
    const { laboratoryId, role, ...data } = input
    try {
      return await this.db.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id, globalRole: 'USER', memberships: { some: { laboratoryId } } },
          data: { ...data, firstAccess: data.passwordHash === undefined ? undefined : null },
          select: { id: true, name: true, email: true },
        })
        await tx.laboratoryMembership.update({
          where: { laboratoryId_userId: { laboratoryId, userId: id } },
          data: { role },
        })
        if (data.passwordHash !== undefined) {
          const now = new Date()
          await tx.passwordReset.updateMany({
            where: { userId: id, usedAt: null },
            data: { usedAt: now },
          })
          await tx.session.updateMany({
            where: { userId: id, revokedAt: null },
            data: { revokedAt: now },
          })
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
      await tx.passwordReset.updateMany({
        where: { userId: id, usedAt: null },
        data: { usedAt: now },
      })
      await tx.session.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: now },
      })
    })
  }
}
