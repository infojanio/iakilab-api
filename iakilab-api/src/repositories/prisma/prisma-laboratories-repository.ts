import { type PrismaClient } from '@prisma/client'
import type { LaboratoriesRepository, LaboratoryInput } from './Iprisma/laboratories-repository.js'

export class PrismaLaboratoriesRepository implements LaboratoriesRepository {
  constructor(private db: PrismaClient) {}

  createLaboratory(data: LaboratoryInput) {
    return this.db.laboratory.create({ data })
  }

  async laboratories() {
    const rows = await this.db.laboratory.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      include: { subscriptions: { orderBy: [{ expiresAt: 'desc' }, { id: 'desc' }], take: 1 } },
    })
    return rows.map((lab) => {
      const subscription = lab.subscriptions[0]
      return {
        id: lab.id,
        name: lab.name,
        document: lab.document ?? '',
        responsible: '',
        active: lab.active,
        planId: subscription?.planId ?? '',
        subscriptionStatus: subscription?.status ?? 'UNCONFIGURED',
      }
    })
  }
}
