import { clientFields } from '../../use-cases/clients/validation.js'
import { AppError } from '../../domain.js'
import type { Prisma, PrismaClient } from '@prisma/client'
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
    return this.db.$transaction(async tx=>{
      const fields={...data,...clientFields(data)}
      await checkDocument(tx,laboratoryId,fields.document)
      return tx.client.create({data:{...fields,laboratoryId}})
    })
  }

  updateClient(laboratoryId:string,id:string,data:Partial<ClientData> & {active?:boolean}) {
    return this.db.$transaction(async tx=>{
      await tx.$queryRaw`SELECT id FROM "Client" WHERE "laboratoryId"=${laboratoryId}::uuid AND id=${id}::uuid FOR UPDATE`
      const current=await tx.client.findFirst({where:{laboratoryId,id,active:true}})
      if(!current)return null
      const fields=clientFields(data,current)
      if(fields.document)await checkDocument(tx,laboratoryId,fields.document,id)
      return tx.client.update({where:{laboratoryId_id:{laboratoryId,id}},data:fields})
    })
  }
}

// Serialize concurrent submissions even when the document does not exist yet.
// Historical rows can contain punctuation or duplicates, so no destructive backfill.
async function checkDocument(tx: Prisma.TransactionClient,lab:string,document:string,id?:string){
  if(!document)return
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${lab+':'+document},0))`
  const rows=await tx.$queryRaw<{id:string}[]>`
    SELECT id FROM "Client" WHERE "laboratoryId"=${lab}::uuid AND active
    AND upper(regexp_replace("document", '[[:space:]./-]', '', 'g'))=${document}
    AND id IS DISTINCT FROM ${id??null}::uuid LIMIT 1`
  if(rows.length)throw new AppError(409,'CLIENT_DOCUMENT_EXISTS')
}
