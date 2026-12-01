import { Prisma, type PrismaClient } from '@prisma/client'
import type { ClientsRepository, ClientData } from './Iprisma/clients-repository.js'

export class PrismaClientsRepository implements ClientsRepository {
  constructor(private db: PrismaClient) {}

  listClients(laboratoryId: string) {
    return this.db.client.findMany({
      where: { laboratoryId, active: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    })
  }

  client(laboratoryId: string, id: string) {
    return this.db.client.findFirst({ where: { laboratoryId, id, active: true } })
  }

  createClient(laboratoryId: string, data: ClientData) {
    return this.db.client.create({ data: { ...data, laboratoryId } })
  }

  async updateClient(
    laboratoryId: string,
    id: string,
    data: Partial<ClientData> & { active?: boolean },
  ) {
    try {
      return await this.db.client.update({
        where: { laboratoryId_id: { laboratoryId, id }, active: true },
        data,
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025')
        return null
      throw error
    }
  }
}
