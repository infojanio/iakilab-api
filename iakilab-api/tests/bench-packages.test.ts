import {library} from '../src/use-cases/bench/library.js'
import {PrismaReportDraftsRepository} from '../src/repositories/prisma/prisma-report-drafts-repository.js'
import {draftData} from '../src/http/controllers/report-drafts/schemas.js'
import {randomUUID} from 'node:crypto'
import {PrismaClient,type BenchMethod,type BenchPackage} from '@prisma/client'
import {it,expect} from 'vitest'
import type {Actor} from '../src/domain.js'
import {AuthService} from '../src/use-cases/auth/auth-service.js'
import type {AuthRepository} from '../src/repositories/prisma/Iprisma/auth-repository.js'
import {benchCommand,ManageBenchUseCase} from '../src/use-cases/bench/manage-bench.js'
import {calculateBench,templates,definitionSchema} from '../src/use-cases/bench/calculation.js'
import {PrismaBenchRepository} from '../src/repositories/prisma/prisma-bench-repository.js'
import {benchProjection,requireCurrentBench} from '../src/repositories/prisma/current-bench.js'
import {renderReportPreview} from '../src/lib/render-report-pdf.js'

function panel(id:string){
 const d=structuredClone(templates.find(t=>t.templateId===id))
 if(d?.kind!=='DIRECT')throw Error(id)
 return d
}
const date='2026-12-08'
it('separa vazio, zero, limite, presença e contagem e preserva o valor antes de arredondar',()=>{
 const d=panel('microbiology')
 const read=(value:string)=>calculateBench(d,{cells:{ecoli:value},date,notes:''},['ecoli'],true)
 expect(read('').missing).toContain('ecoli')
 expect(read('0').errors.ecoli).toBeTruthy()
 expect(read('Ausente').results[0].display).toBe('Ausente')
 const field=d.parameters.find(p=>p.key==='ecoli')!
 for(const expression of ['UFC','NMP'] as const){
  Object.assign(field,{expression,precision:1})
  expect(definitionSchema.safeParse(d).success).toBe(false)
  field.unit=expression+'/100 mL'
  definitionSchema.parse(d)
  expect(read('Ausente').errors.ecoli).toBeTruthy()
  expect(read('0').results[0].display).toBe('0,0')
  expect(read('1,25').results[0]).toMatchObject({display:'1,3',raw:'1.25'})
  expect(read('< 0,01').results[0].display).toBe('< 0,01')
 }
})

it.skipIf(process.env.RUN_POSTGRES_TESTS!=='true')('isola pacotes, planeja OS mista e leva poço e efluente até a prévia',async()=>{
 const url=new URL(process.env.DATABASE_URL??'')
 if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||url.pathname!=='/iakilab_test')throw Error('Use iakilab_test local')
 const db=new PrismaClient()
 const repo=new PrismaBenchRepository(db)
 const auth=new AuthService({laboratory:async()=>({active:true})} as unknown as AuthRepository)
 const useCase=new ManageBenchUseCase(auth,repo)
 const labs=[randomUUID(),randomUUID()]
 const where={laboratoryId:{in:labs}}
 try{
  await db.laboratory.createMany({data:labs.map(id=>({id,slug:id,name:'Laboratório fictício'}))})
  for(const [i,lab] of labs.entries()){
   const actor:Actor={role:'ADMIN',laboratoryId:lab,sessionId:randomUUID(),
    user:{id:randomUUID(),name:'Teste',email:'teste@example.org',passwordHash:'',globalRole:'USER',active:true}}
   const send=(input:object)=>useCase.execute({actor},benchCommand.parse(input))
   const order=await db.serviceOrder.create({data:{laboratoryId:lab,number:'OS-1',operationalClosedAt:new Date()}})
   const orderId=order.id
   const [water,soil]=await Promise.all([i?'Efluente':'Água de poço','Solo'].map(type=>db.sample.create({data:{
    laboratoryId:lab,serviceOrderId:orderId,identification:type,type,origin:'Entrega',status:'Recebida',inspectionDecision:'ACCEPTED',
    collectedAt:new Date(),receivedAt:new Date(),receivedById:actor.user.id,receivedByName:'Teste',arrivalCondition:'Íntegra',
   }})))
   const sampleId=water.id
   const reports=new PrismaReportDraftsRepository(db)
   const base={reportKind:'WATER',templateVersion:'1',identification:'123/2026',customerName:'Teste',
    sampleCode:water.identification,orderReference:order.number,municipality:'Cidade',sampleOrigin:'Entrega',sampleType:water.type,
    collectionDate:date,entryDate:date,collectionAgent:'Teste',
    orderSource:{orderId,sampleIds:[sampleId],bench:{[sampleId]:''},requestId:randomUUID()}}
   const previous=await reports.createDraft(lab,actor.user.id,draftData(base))
   async function approve(id:string){
    const definition=id==='well'?structuredClone(library.find(d=>d.templateId===id)!):panel(id)
    if(definition.kind!=='DIRECT')throw Error('Painel esperado')
    definition.name=id==='well'?'Método compartilhado':definition.name
    definition.reference='Procedimento '+i
    for(const p of definition.parameters)p.method=definition.reference
    if(i&&id==='well')definition.parameters.find(p=>p.key==='conductivity')!.unit='mS/cm'
    const cells=Object.fromEntries(definition.parameters.map((p,j)=>[p.key,p.expression==='VISUAL'?'Visualmente ausente':p.expression==='PRESENCE'?'Ausente':j===1?'< 0,01':'0']))
    const readings={cells,date,notes:'',details:Object.fromEntries(definition.parameters.map(p=>[p.key,{method:definition.reference,unit:p.unit,date,origin:'BENCH'}]))}
    const draft=await send({action:'create',definition,reason:'Teste'}) as BenchMethod
    await send({action:'submit',id:draft.id,revision:1,readings,expected:cells})
    const method=await send({action:'approve',id:draft.id,revision:2}) as BenchMethod
    const fields=definition.parameters.filter(p=>id!=='well'||(i?['ph','conductivity']:['ph','totalChlorine','turbidity']).includes(p.key))
    const item={name:definition.name,familyId:method.familyId,required:true,parameters:fields.map(p=>({
     key:p.key,required:true,unit:p.unit,expression:p.expression??'',reference:'Critério '+i,
    }))}
    const parameterKeys=fields.map(p=>p.key)
    const selected={...readings,cells:Object.fromEntries(parameterKeys.map(k=>[k,cells[k]])),
     details:Object.fromEntries(parameterKeys.map(k=>[k,readings.details[k]]))}
    return {method,definition,readings:selected,item,choice:{methodId:method.id,parameterKeys}}
   }
   const well=await approve('well')
   const primary=await approve('soilPrimary')
   const soilPack=await send({action:'publish-package',definition:{matrix:'SOIL',origin:'Campo',purpose:'Fertilidade',
    source:'Fonte de solo',name:'Solo',items:[primary.item]}}) as BenchPackage
   await send({action:'assign-package',orderId,packageId:soilPack.id,sampleId:soil.id,choices:[primary.choice]})
   expect(await db.benchAssay.count({where:{sampleId:soil.id,methodId:primary.method.id}})).toBe(1)
   const methods=i?[await approve('effluent')]:[well,await approve('microbiology')]
   const list=await repo.methods(lab)
   expect(list.filter(m=>definitionSchema.parse(m.definition).name==='Método compartilhado')).toHaveLength(1)
   expect(list.every(m=>m.laboratoryId===lab)).toBe(true)
   const definition={matrix:'WATER',name:water.type,origin:water.type,purpose:'Teste',source:'Fonte '+i,items:methods.map(m=>m.item)}
   const forged=structuredClone(definition)
   Object.assign(forged.items[0].parameters[0],{analyticalMethod:'Código forjado'})
   await expect(send({action:'publish-package',definition:forged})).rejects.toMatchObject({code:'BENCH_PROCEDURE_REQUIRED'})
   const pending={name:'Pendente',parameters:[],required:true}
   await expect(send({action:'publish-package',definition:{...definition,items:[...definition.items,pending]}})).rejects.toMatchObject({code:'BENCH_PROCEDURE_REQUIRED'})
   const old=await send({action:'publish-package',definition:{...definition,items:[...definition.items,{...pending,required:false}]}}) as BenchPackage
   const command={action:'assign-package',orderId,sampleId,choices:methods.map(m=>m.choice),packageId:old.id}
   await expect(send({...command,choices:[primary.choice]})).rejects.toMatchObject({code:'BENCH_PACKAGE_INVALID'})
   expect(await db.benchAssay.count({where:{sampleId}})).toBe(0)
   const pack=await send({action:'publish-package',previousId:old.id,definition}) as BenchPackage
   const manual={...base,orderSource:undefined,identification:'Manual '+i,
    sheet:{name:definition.name,id:old.id,version:1},waterResults:[{
     id:'manual-test',parameter:'Nitrato',method:'POP teste',quantificationLimit:'0,1',result:'< LQ',
     reference:'Teste',assayDate:date,unit:'mg/L',group:'PHYSICOCHEMICAL',
    }]}
   const manualReport=await reports.createDraft(lab,actor.user.id,draftData(manual))
   expect(manualReport.draftData).toMatchObject({sheet:manual.sheet,waterResults:manual.waterResults})
   expect(manualReport.serviceOrderId).toBeNull()
   command.packageId=pack.id
   await expect(send({...command,sampleId:soil.id})).rejects.toMatchObject({code:'BENCH_PACKAGE_INVALID'})
   if(i){
    const other=await db.benchPackage.findFirstOrThrow({where:{laboratoryId:labs[0]}})
    await expect(reports.createDraft(lab,actor.user.id,draftData({...manual,
     sheet:{id:other.id,name:(other.definition as {name:string}).name,version:other.version}}))).rejects.toMatchObject({code:'REPORT_SOURCE_CONFLICT'})
    await expect(send({...command,packageId:other.id})).rejects.toMatchObject({code:'BENCH_PACKAGE_INVALID'})
    const foreign=await db.benchMethod.findFirstOrThrow({where:{laboratoryId:labs[0]}})
    await expect(send({...command,choices:[{...well.choice,methodId:foreign.id}]})).rejects.toMatchObject({code:'BENCH_PACKAGE_INVALID'})
   }
   await Promise.all([send(command),send(command)])
   const assays=await db.benchAssay.findMany({where:{sampleId}})
   expect(assays).toHaveLength(methods.length)
   for(const assay of assays){
    const {method,definition,readings}=methods.find(m=>m.method.id===assay.methodId)!
    const row={sampleId,assayId:assay.id,revision:0,readings}
    const changed=structuredClone(row)
    const detail=Object.values(changed.readings.details)[0]
    detail.method='Código forjado'
    await expect(send({action:'save',orderId,rows:[changed]})).resolves.toMatchObject({saved:false})
    if(i){
     const foreign=await db.benchMethod.findFirstOrThrow({where:{laboratoryId:labs[0]}})
     Object.assign(detail,{executedMethodId:foreign.id,changeReason:'Teste'})
     await expect(send({action:'save',orderId,rows:[changed]})).resolves.toMatchObject({saved:false})
    }
    await send({action:'save',orderId,rows:[row]})
    await send({action:'review',orderId,assayId:assay.id,revision:1,decision:'submit'})
    expect((await benchProjection(db,lab,orderId,[sampleId])).find(g=>g.assayId===assay.id)?.rows).toEqual([])
    await send({action:'review',orderId,assayId:assay.id,revision:2,decision:'approve'})
    await send({action:'create',previousId:method.id,definition,reason:'Nova versão'})
    await send({action:'archive',id:method.id,revision:3})
   }
   const own=await useCase.execute({actor},{action:'list',orderId}) as {packages:BenchPackage[]}
   expect(own.packages.every(p=>p.laboratoryId===lab)).toBe(true)
   if(process.env.IAKI_SERVICE_PREVIEWS){
    const {writeFile}=await import('node:fs/promises')
    await writeFile(process.env.IAKI_SERVICE_PREVIEWS+'/lab'+i+'.json',JSON.stringify(own))
   }
   const groups=await benchProjection(db,lab,orderId,[sampleId])
   expect(groups.every(g=>g.approved&&g.methodVersion===1)).toBe(true)
   const waterResults=groups.flatMap(g=>g.rows)
   expect(waterResults.map(r=>r.result)).toEqual(expect.arrayContaining(i?['0','< 0,01']:['0','< 0,01','Ausente']))
   expect(waterResults[0].reference).toBe('Critério '+i+' · Fonte '+i)
   const assaysById=Object.fromEntries(groups.map(g=>[g.assayId,{sampleId,methodId:g.methodId,methodVersion:1,revision:g.revision}]))
   const sheet={id:pack.id,version:pack.version,name:definition.name}
   expect(groups.every(g=>g.packageVersion===2&&g.packageId===pack.id)).toBe(true)
   expect(await repo.packages(lab,'all')).toEqual(expect.arrayContaining([expect.objectContaining({id:old.id}),expect.objectContaining({id:pack.id})]))
   const draft={...base,sheet,waterResults,orderSource:{...base.orderSource,assays:assaysById}}
   await expect(reports.transition(lab,previous.id,{action:'EDITED',revision:1,actorId:actor.user.id,
    from:'DRAFT',to:'DRAFT',draft:draftData({...base,waterResults})})).rejects.toMatchObject({code:'REPORT_BENCH_CHANGED'})
   const updated=await reports.transition(lab,previous.id,{action:'EDITED',revision:1,actorId:actor.user.id,
    from:'DRAFT',to:'DRAFT',draft:draftData(draft)})
   expect(updated?.revision).toBe(2)
   expect(updated?.draftData).toMatchObject({sheet})
   await expect(reports.createDraft(lab,actor.user.id,draftData({...draft,sheet:{...sheet,version:1}}))).rejects.toMatchObject({code:'REPORT_SOURCE_CONFLICT'})
   await reports.transition(lab,previous.id,{action:'SUBMITTED',revision:2,actorId:actor.user.id,
    from:'DRAFT',to:'AWAITING_VALIDATION'})
   const check=()=>db.$transaction(tx=>requireCurrentBench(tx,lab,'WATER',draft,true))
   await check()
   const bytes=await renderReportPreview({kind:'WATER',identification:'123/2026',draftData:updated!.draftData},'Teste')
   expect(bytes.length).toBeGreaterThan(1000)
   if(process.env.IAKI_PACKAGE_PDFS){
    const {writeFile}=await import('node:fs/promises')
    await writeFile(process.env.IAKI_PACKAGE_PDFS+'/'+i+'.pdf',bytes)
   }
   if(i){
    // The second laboratory also uses its own copy of the well panel on the mixed order.
    const extra=await db.sample.create({data:{...water,id:randomUUID(),identification:'Outra amostra',type:'Água'}})
    const separate=await send({action:'publish-package',definition:{...definition,name:'Poço',items:[well.item]}}) as BenchPackage
    await send({action:'assign-package',orderId,sampleId:extra.id,packageId:separate.id,choices:[well.choice]})
    const entry=await db.benchAssay.findFirstOrThrow({where:{sampleId:extra.id}})
    await send({action:'save',orderId,rows:[{sampleId:extra.id,assayId:entry.id,revision:0,readings:well.readings}]})
    const saved=await db.benchRecord.findFirstOrThrow({where:{assayId:entry.id}})
    expect(saved.snapshot).toMatchObject({original:{details:{conductivity:{unit:'mS/cm'}}}})
    const another=await approve('well')
    await send({action:'assign-panel',orderId,sampleIds:[extra.id],methodId:another.method.id,parameterKeys:['ph']})
    const competing=await db.benchAssay.findFirstOrThrow({where:{sampleId:extra.id,methodId:another.method.id}})
    await send({action:'save',orderId,rows:[{sampleId:extra.id,assayId:competing.id,revision:0,
     readings:{date,notes:'',cells:{ph:'7'},details:{ph:another.readings.details.ph}}}]})
    for(const assay of [entry,competing]){
     await send({action:'review',orderId,assayId:assay.id,revision:1,decision:'submit'})
     await send({action:'review',orderId,assayId:assay.id,revision:2,decision:'approve'})
    }
    const origins=await benchProjection(db,lab,orderId,[extra.id])
    const pins=Object.fromEntries(origins.map(g=>[g.assayId,{sampleId:extra.id,methodId:g.methodId,methodVersion:1,revision:3}]))
    const conflictKey=extra.id+':ph:'
    const selected=origins.flatMap(g=>g.rows.filter(row=>row.parameterKey!=='ph'||g.assayId===competing.id))
    const resolve=(resultChoices:Record<string,string>)=>db.$transaction(tx=>requireCurrentBench(tx,lab,'WATER',{
     sampleCode:extra.identification,waterResults:selected,orderSource:{orderId,sampleIds:[extra.id],assays:pins,resultChoices},
    },true))
    await expect(resolve({})).rejects.toMatchObject({code:'REPORT_BENCH_CHANGED'})
    await expect(resolve({[conflictKey]:randomUUID()})).rejects.toMatchObject({code:'REPORT_BENCH_CHANGED'})
    await expect(resolve({[conflictKey]:competing.id})).resolves.toEqual(new Set([extra.id]))
   }
   waterResults[0].reference='Alterada'
   await expect(check()).rejects.toMatchObject({code:'REPORT_BENCH_CHANGED'})
  }
 }finally{
  await db.reportEvent.deleteMany({where})
  await db.report.deleteMany({where})
  await db.benchRecord.deleteMany({where})
  await db.benchAssay.deleteMany({where})
  await db.benchPackage.deleteMany({where})
  await db.benchMethod.deleteMany({where})
  await db.sample.deleteMany({where})
  await db.serviceOrder.deleteMany({where})
  await db.laboratory.deleteMany({where:{id:{in:labs}}})
  await db.$disconnect()
 }
})
