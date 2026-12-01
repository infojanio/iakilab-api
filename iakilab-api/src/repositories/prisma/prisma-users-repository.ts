import { Prisma, type PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import type { UsersRepository, LaboratoryUserInput } from './Iprisma/users-repository.js'

export class PrismaUsersRepository implements UsersRepository {
  constructor(private db: PrismaClient) {}

  async createLaboratoryUser(input: LaboratoryUserInput & { passwordHash: string }) {
    const { name, email, passwordHash, laboratoryId, role } = input
    try {
      // Prisma rolls back the entire nested write if the active laboratory cannot be linked.
      const user = await this.db.user.create({
        data: {
          name,
          email,
          passwordHash,
          memberships: {
            create: { role, laboratory: { connect: { id: laboratoryId, active: true } } },
          },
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
