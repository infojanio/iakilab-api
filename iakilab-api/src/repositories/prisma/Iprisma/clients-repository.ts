import type { Client } from '@prisma/client'

export type ClientData = Pick<Client, 'name' | 'document' | 'email' | 'phone' | 'address'> & Partial<Pick<Client, 'personType' | 'tradeName'>>

export interface ClientsRepository {
  listClients(lab: string): Promise<Client[]>
  client(lab: string, id: string): Promise<Client | null>
  createClient(lab: string, data: ClientData): Promise<Client>
  updateClient(
    lab: string,
    id: string,
    data: Partial<ClientData> & { active?: boolean },
  ): Promise<Client | null>
}
