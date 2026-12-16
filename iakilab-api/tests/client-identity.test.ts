import {randomUUID} from 'node:crypto'
import {PrismaClient} from '@prisma/client'
import {expect,it} from 'vitest'
import {client} from '../src/http/controllers/clients/schemas.js'
import {PrismaClientsRepository} from '../src/repositories/prisma/prisma-clients-repository.js'
import {clientFields,validPhone,validDocument} from '../src/use-cases/clients/validation.js'

const base={name:'Teste',address:'Rua de teste',document:'529.982.247-25',email:'',phone:''}
it('valida tipo, verificadores, contatos e campos da pessoa jurídica',()=>{
 expect(clientFields({...base,personType:'PF',tradeName:'Empresa'})).toMatchObject({document:'52998224725',tradeName:null})
 expect(clientFields({...base,document:'12.abc.345/01de-35'})).toMatchObject({personType:'PJ',document:'12ABC34501DE35'})
 expect(validDocument('04.252.011/0001-10','PJ')).toBe(true)
 for(const document of ['52998224726','12ABC34501DE36','12ABC34501DE3A','00.000.000/0000-00'])
  expect(validDocument(document)).toBe(false)
 expect(()=>clientFields({...base,personType:'PJ'})).toThrow('INVALID_CLIENT_DOCUMENT')
 expect(()=>clientFields({...base,phone:'123'})).toThrow('INVALID_CLIENT_PHONE')
 expect(client.parse({...base,email:' a+b@sub.example.org '} ).email).toBe('a+b@sub.example.org')
 expect(client.partial().safeParse({email:'a@'}).success).toBe(false)
 for(const phone of ['(11) 3456-7890','(11) 98765-4321','+55 11 98765-4321','+1 202 555 0111'])expect(validPhone(phone)).toBe(true)
})

it.runIf(process.env.RUN_POSTGRES_TESTS==='true')('preserva legado e OS e serializa duplicatas por laboratório',async()=>{
 const url=new URL(process.env.DATABASE_URL!)
 if(url.pathname!=='/iakilab_test'||!['localhost','127.0.0.1'].includes(url.hostname))throw Error('Use iakilab_test local')
 const db=new PrismaClient()
 const repo=new PrismaClientsRepository(db)
 const ids=[randomUUID(),randomUUID()]
 const [lab,other]=ids
 try{
  await db.laboratory.createMany({data:ids.map(id=>({id,name:'Fictício',slug:id}))})
  const old=await db.client.create({data:{...base,laboratoryId:lab}})
  expect((await repo.listClients(lab))[0].personType).toBeNull()
  const order=await db.serviceOrder.create({data:{laboratoryId:lab,clientId:old.id,number:'000001'}})
  await expect(repo.createClient(lab,{...base,document:'52998224725'})).rejects.toMatchObject({code:'CLIENT_DOCUMENT_EXISTS'})
  await repo.createClient(other,base)
  expect(await repo.updateClient(other,old.id,{name:'Outro'})).toBeNull()
  await repo.updateClient(lab,old.id,{...base,personType:'PF',name:'Novo nome'})
  expect(await db.serviceOrder.findUnique({where:{id:order.id},include:{client:true}})).toMatchObject({client:{id:old.id,name:'Novo nome',address:base.address}})
  const pj={...base,personType:'PJ' as const,tradeName:'Fantasia',document:'12.abc.345/01de-35'}
  const results=await Promise.allSettled([repo.createClient(lab,pj),repo.createClient(lab,{...pj,document:'12ABC34501DE35'})])
  expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1)
  expect(results.find(r=>r.status==='rejected')).toMatchObject({reason:{code:'CLIENT_DOCUMENT_EXISTS'}})
  const company=await db.client.findFirstOrThrow({where:{laboratoryId:lab,personType:'PJ'}})
  await expect(repo.updateClient(lab,company.id,{document:base.document,personType:'PF'})).rejects.toMatchObject({code:'CLIENT_DOCUMENT_EXISTS'})
  expect(await repo.updateClient(lab,company.id,{document:'04252011000110'})).toMatchObject({tradeName:'Fantasia'})
  expect(await repo.updateClient(lab,company.id,{personType:'PF',document:''})).toMatchObject({tradeName:null})
 }finally{
  const where={laboratoryId:{in:ids}}
  await db.serviceOrder.deleteMany({where})
  await db.client.deleteMany({where})
  await db.laboratory.deleteMany({where:{id:{in:ids}}})
  await db.$disconnect()
 }
})
