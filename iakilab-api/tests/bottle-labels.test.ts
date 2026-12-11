import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { expect, it } from 'vitest'
import type { FastifyRequest } from 'fastify'
import { bottleLabel } from '../src/http/controllers/samples/print-labels.js'
import { PrismaSamplesRepository } from '../src/repositories/prisma/prisma-samples-repository.js'
import { AuthService } from '../src/use-cases/auth/auth-service.js'
import { PrintLabelsUseCase } from '../src/use-cases/samples/print-labels.js'
import type { Actor } from '../src/domain.js'
import { MemoryAuth } from './memory-auth.js'

it.skipIf(process.env.RUN_POSTGRES_TESTS!=='true')('prints and resolves persistent bottle labels in the authorized laboratory',async()=>{
 const url=new URL(process.env.DATABASE_URL??'')
 if (!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||url.pathname!=='/iakilab_test')
  throw Error('Use PostgreSQL local exclusivo iakilab_test.')
 const db=new PrismaClient()
 const [lab,other]=[randomUUID(),randomUUID()]
 const repo=new MemoryAuth()
 const actor=(laboratoryId:string):Actor=>{
  const user={id:randomUUID(),email:randomUUID()+'@example.test',name:'Analista',active:true,
   globalRole:'USER' as const,passwordHash:''}
  repo.users.push(user)
  repo.links.push({laboratoryId,userId:user.id,role:'ANALISTA',active:true,laboratory:{id:laboratoryId,name:laboratoryId,active:true}})
  return {user,laboratoryId,role:'ANALISTA',sessionId:randomUUID()}
 }
 const home={actor:actor(lab)},foreign={actor:actor(other)}
 const service=new PrintLabelsUseCase(new AuthService(repo),new PrismaSamplesRepository(db))
 try {
  await db.laboratory.createMany({data:[lab,other].map(id=>({id,slug:id,name:'Laboratório fictício'}))})
  const sample=await db.sample.create({data:{laboratoryId:lab,identification:'0023',origin:'Coleta própria',type:'Água tratada',
   status:'Coletada',analyses:[],collectedAt:new Date('2026-12-09T11:40:00Z')}})
  const legacy=await db.sample.create({data:{laboratoryId:lab,identification:'0024',origin:'Entrega externa',type:'Solo',
   status:'Coletada',analyses:[],collectedAt:new Date('2026-12-09T11:40:00Z'),depth:'0–20 cm'}})
  const route=await db.collectionRoute.create({data:{laboratoryId:lab,plannedDate:new Date('2026-12-09'),collector:'Coletor previsto'}})
  const stop=await db.collectionStop.create({data:{laboratoryId:lab,routeId:route.id,position:1,location:'Torneira de teste',
   pointCode:'UTS001',sampleCode:'0023',sheet:'FICHA',bottles:2,fieldRecord:{collectorName:'João Teste'}}})
  const refs=[1,2].map(number=>({stopId:stop.id,sampleId:sample.id,number}))
  const data=await db.collectionBottle.createManyAndReturn({data:refs.map((ref,index)=>({...ref,laboratoryId:lab,collected:index===0,
   purpose:index===0?'Físico-química':'Microbiologia'})),select:{number:true,labelNumber:true}})
  const [first,second]=await service.bottles(home,refs)
  expect(first).toMatchObject({identification:'0023',bottleNumber:1,purpose:'Físico-química',sampleId:sample.id,pointCode:'UTS001',collector:'João Teste'})
  expect(second).toMatchObject({identification:'0023',bottleNumber:2,purpose:'Microbiologia',sampleId:sample.id,collectedAt:null})
  expect(second.collector).toBeUndefined()
  expect(first.code).not.toBe(second.code)
  expect(first.qr).toMatch(/^data:image\/png;base64,/)
  expect(await bottleLabel(service)({params:{code:first.code},query:{},actor:home.actor} as FastifyRequest)).toEqual(first)
  for (const row of data) {
   const label=await service.bottle(home,row.labelNumber)
   expect(label).toEqual(row.number===1?first:second)
   await expect(service.bottle(foreign,row.labelNumber)).rejects.toMatchObject({status:404})
  }
  await expect(service.bottles(foreign,refs)).rejects.toMatchObject({status:404})
  await expect(service.bottles(home,[refs[0],{...refs[1],sampleId:legacy.id}])).rejects.toMatchObject({status:404})
  await db.collectionStop.update({where:{id:stop.id},data:{location:'Descrição corrigida'}})
  const replaced=await service.bottle(home,data.find(row=>row.number===1)!.labelNumber,{purpose:'Físico-química',preservation:'Instrução registrada'})
  expect(replaced).toMatchObject({code:first.code,qr:first.qr,location:'Descrição corrigida',preservation:'Instrução registrada'})
  expect(await service.execute(home,[legacy.id])).toEqual([{id:legacy.id,identification:'0024',origin:'Entrega externa'}])
  expect(await service.execute(home,[legacy.id],true)).toMatchObject([{id:legacy.id,details:{depth:'0–20 cm'},containers:[]}])
 }finally {
  await db.collectionBottle.deleteMany({where:{laboratoryId:lab}})
  await db.collectionStop.deleteMany({where:{laboratoryId:lab}})
  await db.collectionRoute.deleteMany({where:{laboratoryId:lab}})
  await db.sample.deleteMany({where:{laboratoryId:lab}})
  await db.laboratory.deleteMany({where:{id:{in:[lab,other]}}})
  await db.$disconnect()
 }
},30_000)
