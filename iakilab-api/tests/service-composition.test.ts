import {PrismaServiceOrderRepository} from '../src/repositories/prisma/prisma-service-order-repository.js'
import {PrismaInventoryRepository} from '../src/repositories/prisma/prisma-inventory-repository.js'
import {pilots} from '../../iakilab-painel/src/services/pilots'
import { randomUUID } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { PrismaClient, type BenchMethod, type BenchPackage } from '@prisma/client'
import { it, expect } from 'vitest'
import { library } from '../src/use-cases/bench/library.js'
import { calculateBench, definitionSchema, type Definition } from '../src/use-cases/bench/calculation.js'
import { serviceFields } from '../src/use-cases/bench/packages.js'
import { benchCommand, ManageBenchUseCase } from '../src/use-cases/bench/manage-bench.js'
import { PrismaBenchRepository } from '../src/repositories/prisma/prisma-bench-repository.js'
import { benchProjection, requireCurrentBench } from '../src/repositories/prisma/current-bench.js'
import { renderReportPdf, renderReportPreview } from '../src/lib/render-report-pdf.js'
import { AuthService } from '../src/use-cases/auth/auth-service.js'
import type { AuthRepository } from '../src/repositories/prisma/Iprisma/auth-repository.js'
import type { Actor } from '../src/domain.js'

const date='2026-12-16'
function template(id:string){
 return definitionSchema.parse(library.find(t=>t.templateId===id))
}
it('expõe uma ficha ampla por finalidade e calcula apenas os indicadores selecionados',()=>{
 expect(library).toHaveLength(9)
 library.forEach(d=>definitionSchema.parse(d))
 expect(serviceFields(template('well'))).toHaveLength(45)
 expect(serviceFields(template('soilComplete'))).toHaveLength(37)
 const d=template('fertility')
 const batch=calculateBench(d,{cells:{soil0:'2',soil1:'1'},date,notes:''},['index9'])
 expect(batch.missing).toEqual([])
 expect(batch.results.map(r=>r.display)).toEqual(['3,00'])
 expect(calculateBench(d,batch.original,['index0']).missing).toEqual(['soil2','soil3'])
})

it.runIf(process.env.RUN_POSTGRES_TESTS==='true')('planeja dois serviços de água e duas profundidades com auxiliares sem alterar históricos',async()=>{
 const url=new URL(process.env.DATABASE_URL!)
 if(url.pathname!=='/iakilab_test'||!['localhost','127.0.0.1'].includes(url.hostname))throw Error('Use iakilab_test local')
 const db=new PrismaClient()
 const repo=new PrismaBenchRepository(db)
 const auth=new AuthService({laboratory:async()=>({active:true})} as unknown as AuthRepository)
 const service=new ManageBenchUseCase(auth,repo)
 const laboratoryId=randomUUID()
 const actor:Actor={role:'ADMIN',laboratoryId,sessionId:randomUUID(),
  user:{id:randomUUID(),name:'Teste',email:'teste@example.org',passwordHash:'',globalRole:'USER',active:true}}
 const send=(data:object)=>service.execute({actor},benchCommand.parse(data))
 const where={laboratoryId}
 const directory=process.env.IAKI_SERVICE_PREVIEWS
 async function approved(id:string,previousId?:string){
  const definition=template(id)
  const codes:Record<string,string>={nitrate:'SMEWW 4500 NO₃⁻ D',ecoli:'SMEWW 9221 F',apparentColor:'SMEWW 2120 E',soilOil:'EPA 9071B'}
  if(definition.kind==='DIRECT')for(const f of definition.parameters)f.method=id==='microbiology'?'POP alternativo':codes[f.key]??'POP fictício '+f.key
  const method=await send({action:'create',definition,previousId,reason:'Homologação local'}) as BenchMethod
  const cells=Object.fromEntries(definition.kind==='DIRECT'?definition.parameters.map(f=>[f.key,f.expression==='VISUAL'?'Visualmente ausente':f.expression==='PRESENCE'?'Ausente':'1']):
   ['2','1','0,1','0','3','0,2'].map((v,i)=>['soil'+i,v]))
  const readings={cells,date,notes:''}
  const expected=Object.fromEntries(calculateBench(definition,readings,[],true).results.map(r=>[r.key,r.display]))
  const doc={action:'submit-document',id:method.id,revision:1}
  if(id==='well'){
    expect(benchCommand.safeParse({...doc,readings}).success).toBe(false)
    await expect(service.execute({actor:{...actor,role:'ANALISTA'}},benchCommand.parse(doc))).rejects.toBeDefined()
    await expect(service.execute({actor:{...actor,laboratoryId:randomUUID()}},benchCommand.parse(doc))).rejects.toBeDefined()
    const results=await Promise.allSettled([send(doc),send(doc)])
    expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1)
    const saved=await db.benchMethod.findFirstOrThrow({where:{...where,id:method.id}})
    expect(saved.evidence).toMatchObject({kind:'DOCUMENT',sourceRevision:1,actorId:actor.user.id})
    expect(saved.evidence).not.toHaveProperty('calculation')
  }else{
    if(id==='fertility')await expect(send(doc)).rejects.toMatchObject({code:'BENCH_CALCULATION_REQUIRED'})
    await send({action:'submit',id:method.id,revision:1,readings,expected})
  }
  await send({action:'approve',id:method.id,revision:2})
  return {method,definition}
 }
 function item({method,definition}:{method:BenchMethod;definition:Definition},keys:string[],aux:string[]=[]){
  return {name:definition.name,familyId:method.familyId,methodId:method.id,required:true,
   parameters:serviceFields(definition).filter(f=>keys.includes(f.key)).map(f=>({
    key:f.key,unit:f.unit,expression:'expression' in f?f.expression??'':'',required:true,auxiliary:aux.includes(f.key),reference:'',
   }))}
 }
 async function publish(name:string,items:ReturnType<typeof item>[],matrix='WATER',previousId?:string){
  const definition={matrix,name,items,purpose:'Teste',source:pilots.find(p=>p.name===name)?.source??'Fonte '+name,origin:'Teste'}
  const pack=await send({action:'publish-package',definition,previousId}) as BenchPackage
  return {packageId:pack.id,choices:items.map(i=>({methodId:i.methodId,parameterKeys:i.parameters.map(p=>p.key)}))}
 }
 async function order(number:string,type:string,codes:string[]){
  const {id:orderId}=await db.serviceOrder.create({data:{...where,number,sampleOrigin:number==='piloto-2'?'EXTERNAL_DELIVERY':'OWN_COLLECTION',operationalClosedAt:new Date()}})
  const samples=await Promise.all(codes.map(identification=>db.sample.create({data:{...where,
   serviceOrderId:orderId,type,collectionPoint:identification,identification,status:'Recebida',origin:'Teste',inspectionDecision:'ACCEPTED',
   receivedById:actor.user.id,receivedByName:'Teste',arrivalCondition:'Íntegra',collectedAt:new Date(),receivedAt:new Date(),
  }})))
  return {orderId,samples}
 }
 async function fill(orderId:string,sampleId:string,methodId:string,cells:Record<string,string>,soilSource?:object){
  const assay=await db.benchAssay.findFirstOrThrow({where:{...where,methodId,sampleId},include:{method:true}})
  const definition=definitionSchema.parse(assay.method.definition)
  const details=definition.kind==='DIRECT'?Object.fromEntries(definition.parameters.filter(f=>f.key in cells)
   .map(f=>[f.key,{method:f.method,unit:f.unit,origin:'BENCH',date:f.key==='ecoli'?'2026-12-17':date,reason:cells[f.key]==='Não realizado'?'Fora do contrato':undefined}])):undefined
  const readings={cells,date,notes:'',details,soilSource}
  const result=await send({action:'save',orderId,rows:[{assayId:assay.id,sampleId,revision:0,readings}]})
  expect(result).toMatchObject({saved:true})
  for(const [i,decision] of ['submit','approve'].entries())await send({action:'review',assayId:assay.id,orderId,revision:i+1,decision})
  return {assayId:assay.id,revision:3}
 }
 try{
  await db.laboratory.create({data:{id:laboratoryId,name:'Teste',slug:laboratoryId}})
  const partial={action:'save-sheet',matrix:'WATER',content:{schema:2,step:2,name:'Piloto',model:'',context:'',purpose:'',source:'',origin:'',rows:[]}}
  const first=await send(partial) as {id:string;revision:number}
  const second=await send(partial) as {id:string}
  expect(first.id).not.toBe(second.id)
  const base={id:first.id,revision:first.revision}
  const concurrent=await Promise.allSettled([send({...partial,base}),send({...partial,base})])
  expect(concurrent.filter(r=>r.status==='fulfilled')).toHaveLength(1)
  expect(await send({action:'sheet-drafts',matrix:'WATER',id:first.id})).toHaveLength(2)
  expect(await repo.sheetDrafts(randomUUID(),'WATER',first.id)).toHaveLength(0)
  expect(await send({action:'sheet-drafts',matrix:'SOIL'})).toHaveLength(0)
  await expect(send({...partial,base})).rejects.toMatchObject({code:'BENCH_REVISION_CONFLICT'})
  const water=await approved('well')
  {
  const keys=['ph','ammoniacal','phosphorus']
  const plan=item(water,keys)
  const source='CONAMA 357/2005',origin='Água doce · classe 2'
  const parameters=plan.parameters.map((p,position)=>{
    const operator=p.key==='ph'?'Faixa':p.key==='phosphorus'?'Máximo por ambiente':'Máximo por pH'
    const bounds=p.key==='ph'?{lower:'6',upper:'9'}:{}
    const basis={source,edition:'2005',condition:origin,expression:p.key==='phosphorus'?'P':p.key==='ph'?'pH':'N',unit:p.unit}
    return {...p,position,reportGroup:"Físico-químicos",criterion:{operator,item:'Art. 15',...bounds,basis},reference:[operator,bounds.lower,bounds.upper,'Art. 15'].filter(Boolean).join(' ')}
  })
  expect(parameters).toHaveLength(3)
  const definition={name:'Água superficial — Classe 2 — CONAMA 357/2005',origin,source,matrix:'WATER',
    purpose:'Monitoramento',context:'Rio e represa',items:[{...plan,parameters}]}
  const baseDraft={id:second.id,revision:1}
  await expect(send({action:'publish-package',definition,draft:baseDraft})).rejects.toMatchObject({code:'BENCH_PACKAGE_INVALID'})
  await send({...partial,base:baseDraft,content:{...partial.content,step:5,name:definition.name,source,stage:origin,
    context:definition.context,purpose:definition.purpose,rows:parameters.map(p=>({
      group:p.reportGroup,key:p.key,method:water.method.id,operator:p.criterion.operator,criterion:p.criterion.item,
      lower:p.criterion.lower,upper:p.criterion.upper,...p.criterion.basis
    }))}})
  const draft={id:second.id,revision:2}
  const pilot=await send({action:'publish-package',definition,draft}) as BenchPackage
  await expect(send({action:'publish-package',definition,draft})).rejects.toMatchObject({code:'BENCH_REVISION_CONFLICT'})
  expect(await db.benchPackage.count({where})).toBe(1)
  const orders=new PrismaServiceOrderRepository(db)
  const intake={internalUnit:'Piloto',requestedService:definition.name,contractedPackageId:pilot.id}
  await expect(orders.createOrder(randomUUID(),intake)).rejects.toMatchObject({code:'BENCH_PACKAGE_INVALID'})
  const os=await orders.createOrder(laboratoryId,intake)
  const orderId=os!.id
  const batch=[]
  for(const [index,point] of ['Rio, montante','Rio, jusante','Represa'].entries()){
    const sample=await db.sample.create({data:{...where,serviceOrderId:orderId,type:'Água',collectionPoint:point,
      identification:'AM-00'+(index+1),status:'Recebida',origin:'Teste',inspectionDecision:'ACCEPTED',
      receivedById:actor.user.id,receivedByName:'Teste',arrivalCondition:'Íntegra',collectedAt:new Date(),receivedAt:new Date()}})
    await send({action:'assign-package',orderId,sampleId:sample.id,packageId:pilot.id,choices:[{methodId:water.method.id,parameterKeys:keys}]})
    const assay=await db.benchAssay.findFirstOrThrow({where:{...where,sampleId:sample.id}})
    const details=Object.fromEntries(serviceFields(water.definition).filter(f=>keys.includes(f.key)).map(f=>[f.key,{unit:f.unit,method:'POP fictício '+f.key,date,origin:'BENCH'}]))
    batch.push({assayId:assay.id,sampleId:sample.id,revision:0,readings:{environment:index===2?'lentic':'lotic',
      cells:{ph:index===1?'8,6':'7',ammoniacal:'1',phosphorus:'0,06'},details,date,notes:''}})
  }
  expect(await send({action:'save',orderId,rows:batch})).toMatchObject({saved:true})
  const inventory=new PrismaInventoryRepository(db)
  const reagent=await db.stockItem.create({data:{...where,name:'Reagente piloto',unit:'mL',minimum:0}})
  const lot=await db.stockLot.create({data:{...where,itemId:reagent.id,code:'TESTE',receivedOn:new Date('2020-01-01'),balance:10}})
  const consume=(quantity:string)=>inventory.execute(laboratoryId,actor.user,{action:'assay',data:{lotId:lot.id,assayId:batch[0].assayId,revision:1,quantity}})
  await Promise.all([consume('2'),consume('2')])
  await expect(consume('3')).rejects.toMatchObject({code:'BENCH_ALREADY_CONSUMED'})
  expect((await db.stockLot.findFirstOrThrow({where})).balance.toString()).toBe('8')
  expect(await db.stockMovement.count({where})).toBe(1)
  const submission={
    action:'submit-batch',methodId:water.method.id,orderId,note:'Conferência das três amostras',
    rows:batch.map(({assayId,sampleId})=>({assayId,sampleId,revision:1})),
  }
  const [firstRow,lastRow]=submission.rows
  expect(benchCommand.safeParse({...submission,rows:[firstRow,firstRow]}).success).toBe(false)
  expect(benchCommand.safeParse({...submission,decision:'approve'}).success).toBe(false)
  const analyst={...actor,role:'ANALISTA' as const}
  await expect(service.execute({actor:analyst,laboratoryId:randomUUID()},benchCommand.parse(submission))).rejects.toMatchObject({status:403})
  await expect(send({...submission,rows:[firstRow,{...lastRow,sampleId:firstRow.sampleId}]})).rejects.toMatchObject({code:'BENCH_BATCH_METHOD'})
  await expect(send({...submission,rows:[firstRow,{...lastRow,revision:9}]})).rejects.toMatchObject({code:'BENCH_REVISION_CONFLICT'})
  expect(await db.benchRecord.count({where:{...where,stage:'IN_REVIEW'}})).toBe(0)
  const submit=()=>service.execute({actor:analyst},benchCommand.parse(submission))
  const parallel=await Promise.allSettled([submit(),submit()])
  expect(parallel.filter(result=>result.status==='fulfilled')).toHaveLength(1)
  expect(await db.benchRecord.count({where:{...where,stage:'IN_REVIEW',note:submission.note,revision:2}})).toBe(3)
  await expect(service.execute({actor:analyst},benchCommand.parse({action:'review',decision:'approve',assayId:firstRow.assayId,revision:2,orderId}))).rejects.toMatchObject({status:403})
  for(const [index,row] of batch.entries()){
    const saved=await db.benchRecord.findFirstOrThrow({where:{...where,assayId:row.assayId,revision:1}})
    const snapshot=saved.snapshot as unknown as {results:{key:string;evaluation:string}[]}
    expect(snapshot.results.find(r=>r.key==='phosphorus')?.evaluation).toContain(index===2?'Divergência':'Dentro')
    expect(snapshot.results.find(r=>r.key==='ammoniacal')?.evaluation).toContain(index===1?'Divergência':'Dentro')
    const review=(revision:number,decision:string)=>send({action:'review',orderId,assayId:row.assayId,revision,decision,note:'Conferência do piloto'})
    expect(saved.snapshot).toEqual((await db.benchRecord.findFirstOrThrow({where:{...where,assayId:row.assayId,revision:2}})).snapshot)
    if(index===1){
      await review(2,'return')
      await send({action:'save',orderId,rows:[{...row,revision:3,readings:{...row.readings,notes:'Resultado confirmado'}}]})
      await review(4,'submit')
    }
    await review(index===1?5:2,'approve')
  }
  const projected=await benchProjection(db,laboratoryId,orderId,batch.map(r=>r.sampleId))
  expect(projected).toHaveLength(3)
  expect(JSON.stringify(projected)).toContain('Divergência')
  }
  const micro=await approved('microbiology')
  // Replacing an analytical procedure requires an approved, compatible local version and reason.
  const changePlan=await publish('Revisão de procedimento',[item(water,['ecoli'])])
  const changeOrder=await order('troca','Água',['R-1'])
  const changeSample=changeOrder.samples[0].id
  await send({action:'assign-package',...changePlan,orderId:changeOrder.orderId,sampleId:changeSample})
  const changeAssay=await db.benchAssay.findFirstOrThrow({where:{...where,sampleId:changeSample}})
  function saveChange(changeReason:string){
   const detail={date,unit:'100 mL',method:'POP alternativo',origin:'BENCH',executedMethodId:micro.method.id,changeReason}
   return send({action:'save',orderId:changeOrder.orderId,rows:[{sampleId:changeSample,assayId:changeAssay.id,revision:0,
    readings:{date,notes:'',cells:{ecoli:'Ausente'},details:{ecoli:detail}}}]})
  }
  await expect(saveChange('')).resolves.toMatchObject({saved:false})
  await expect(saveChange('Alteração documentada')).resolves.toMatchObject({saved:true})
  for(const [i,decision] of ['submit','approve'].entries())await send({action:'review',assayId:changeAssay.id,orderId:changeOrder.orderId,revision:i+1,decision})
  expect((await benchProjection(db,laboratoryId,changeOrder.orderId,[changeSample]))[0].rows[0].method).toBe('POP alternativo')
  const basic=[item(water,['ph','turbidity'])]
  const extended=[item(water,['ph','totalIron','ecoli']),item(micro,['ecoli'])]
  const packages=[await publish('Básico',basic),await publish('Ampliado',extended)]
  const primary=await approved('soilComplete')
  const environment=await approved('environment')
  for(const [index,pilot] of pilots.slice(0,8).entries()){
   const kind=pilot.matrix
   const method=index===5?environment:index===6?primary:water
   const keys=pilot.rows.map(r=>r.key==='chlorine'?'freeChlorine':r.key)
   const scope=item(method,keys)
   scope.parameters.sort((a,b)=>keys.indexOf(a.key)-keys.indexOf(b.key))
   expect(scope.parameters).toHaveLength(keys.length)
   if(index===7)for(const param of scope.parameters.filter(f=>['ph','waterTemperature'].includes(f.key))){
    const basis={source:'Licença fictícia 17',edition:'2026',condition:'Saída autorizada para teste',expression:param.key,unit:param.unit}
    const criterion=param.key==='ph'?{operator:'Faixa',lower:'5',upper:'8',item:'Art. 1',basis}:{operator:'Máximo',upper:'30',item:'Art. 2',basis}
    Object.assign(param,{criterion,reference:param.key==='ph'?'Faixa 5 8 Art. 1':'Máximo 30 Art. 2'})
   }
   const plan=await publish(pilot.name,[scope],kind)
   const name='piloto-'+index
   const {orderId,samples}=await order(name,kind==='SOIL'?'Solo':'Água',index===0?['Rede A','Rede B']:index===6?['S1','S2']:['P-'+index])
   for(const sample of samples){
    const command={action:'assign-package',orderId,sampleId:sample.id,...plan}
    await Promise.all([send(command),send(command)])
    const values:Record<string,string>={ph:'4,95',freeChlorine:'0,53',alkalinity:'76',fluoride:index===1?'Não realizado':'0,00',nitrate:'3,0',soilOil:'< 3,34',benzene:'< 1,0'}
    const cells=Object.fromEntries(scope.parameters.map(p=>[p.key,p.expression==='PRESENCE'?'Ausente':p.expression==='VISUAL'?'Visualmente ausente':values[p.key]??'1']))
    if(sample.identification==='Rede B')cells.ecoli='Presente'
    await fill(orderId,sample.id,method.method.id,cells)
   }
   const sampleIds=samples.map(s=>s.id)
   const groups=await benchProjection(db,laboratoryId,orderId,sampleIds)
   expect(groups).toHaveLength(samples.length)
   for(const group of groups){
    expect(group.approved).toBe(true)
    expect(group.rows).toHaveLength(keys.length)
    if(index===7){
     for(const row of group.rows.slice(0,2)){
      expect(row.reference).toContain('Licença fictícia 17')
      expect(row.method).toBe('POP fictício '+row.parameterKey)
     }
    }
    if(index===2){
     expect(group.rows.map(r=>r.method)).toEqual(['SMEWW 4500 NO₃⁻ D','SMEWW 9221 F'])
     expect(group.rows[0].reference).toContain('CONAMA 396')
    }
    if(index===0&&water.definition.kind==='DIRECT'){
     const params=water.definition.parameters
     expect(group.rows.map(r=>r.method)).toEqual(keys.map(k=>params.find(f=>f.key===k)?.method))
     expect(new Set(group.rows.map(r=>r.assayDate)).size).toBe(2)
    }
    if(kind==='WATER')expect(group.rows.map(r=>r.parameterKey)).toEqual(keys)
   }
   if(kind==='WATER'){
    for(const sample of samples){
     const g=groups.find(g=>g.sampleId===sample.id)!
     const sheet={id:g.packageId,name:g.packageName,version:g.packageVersion}
     const orderSource={sampleIds:[sample.id],orderId,assays:{[g.assayId]:{sampleId:g.sampleId,methodId:g.methodId,methodVersion:g.methodVersion,revision:g.revision}},requestId:randomUUID(),bench:{[sample.id]:''}}
     const draft={orderSource,sheet,sampleOrigin:sample.collectionPoint,sampleCode:sample.identification,waterResults:g.rows}
     await db.$transaction(tx=>requireCurrentBench(tx,laboratoryId,kind,draft,true))
     const report={kind,identification:name,draftData:draft}
     const preview=await renderReportPreview(report,'Teste fictício')
     const final=await renderReportPdf(report,'Teste fictício',new URL('https://example.org/test?code=DEMO'))
     expect(final.length).toBeGreaterThan(1000)
     if(directory){
      await writeFile(directory+'/'+sample.identification+'-preview.pdf',preview)
      await writeFile(directory+'/'+sample.identification+'-final.pdf',final)
     }
    }
    continue
   }
   const assays=Object.fromEntries(groups.map(g=>[g.assayId,{sampleId:g.sampleId,methodId:g.methodId,methodVersion:g.methodVersion,revision:g.revision}]))
   const orderSource={sampleIds,orderId,assays,requestId:randomUUID(),bench:Object.fromEntries(sampleIds.map(id=>[id,'']))}
   const draft=
    {orderSource,soilParameters:groups[0].rows,soilSamples:samples.map((s,i)=>({
     id:s.id,analyticalCode:s.identification,identification:'Solo '+i,depth:i?'20–40 cm':'0–20 cm',
     results:Object.fromEntries(groups.find(g=>g.sampleId===s.id)!.rows.map(row=>[row.id,row.result])),
    }))}
   await db.$transaction(tx=>requireCurrentBench(tx,laboratoryId,kind,draft,true))
   const pdf=await renderReportPreview({kind,identification:name,draftData:draft},'Teste fictício')
   expect(pdf.length).toBeGreaterThan(1000)
   if(directory)await writeFile(directory+'/'+name+'.pdf',pdf)
  }
  const fertility=await approved('fertility')
  const soilItems=[item(primary,['soil-2','soil-3','soil-9','soil-35'],['soil-9','soil-35']),item(fertility,['index0'])]
  const soil=await publish('Fertilidade',soilItems,'SOIL')
  for(const [i,name] of ['basico','ampliado','solo'].entries()){
   const kind=i===2?'SOIL':'WATER'
   const {orderId,samples}=await order(name,i===2?'Solo':'Água',i===2?['S-01','S-02']:['A-0'+i])
   const plan=i===2?soil:packages[i]
   for(const [j,sample] of samples.entries()){
    const sampleId=sample.id
    const command={action:'assign-package',orderId,sampleId,...plan}
    if(i===0)await expect(send({...command,choices:[{methodId:water.method.id,parameterKeys:['ph','turbidity','ecoli']}]})).rejects.toMatchObject({code:'BENCH_PACKAGE_INVALID'})
    if(i===2){
     const missing=structuredClone(soilItems)
     missing[0].parameters=missing[0].parameters.filter(p=>p.key!=='soil-35')
     const invalid=await publish('Incompleto',missing,'SOIL')
     await expect(send({...command,...invalid})).rejects.toMatchObject({code:'BENCH_INPUT_MISSING'})
    }
    await Promise.all([send(command),send(command)])
    if(i===0){
     await fill(orderId,sampleId,water.method.id,{ph:'0',turbidity:'< 0,01'})
     await publish('Básico revisado',[item(water,['ph'])],'WATER',plan.packageId)
     await approved('well',water.method.id)
     await send(command)
    }else if(i===1){
     await fill(orderId,sampleId,water.method.id,{ph:'7',totalIron:'0',ecoli:'Ausente'})
     await fill(orderId,sampleId,micro.method.id,{ecoli:'Presente'})
    }else{
     const pin=await fill(orderId,sampleId,primary.method.id,{'soil-2':String(j+2),'soil-3':'1','soil-9':'0,1','soil-35':'23'})
     await fill(orderId,sampleId,fertility.method.id,{},pin)
    }
   }
   const sampleIds=samples.map(s=>s.id)
   const groups=await benchProjection(db,laboratoryId,orderId,sampleIds)
   expect(groups.every(g=>g.approved&&g.methodVersion===1)).toBe(true)
   const assays=Object.fromEntries(groups.map(g=>[g.assayId,{sampleId:g.sampleId,methodId:g.methodId,methodVersion:g.methodVersion,revision:g.revision}]))
   const resultChoices:Record<string,string>={}
   if(i===1){
    const e=groups.find(g=>g.methodId===micro.method.id)!
    const key=e.resultKeys[e.rows[0].id]
    expect(groups.filter(g=>Object.values(g.resultKeys).includes(key))).toHaveLength(2)
    resultChoices[key]=e.assayId
   }
   const selected=groups.flatMap(g=>g.rows.filter(row=>!resultChoices[g.resultKeys[row.id]]||resultChoices[g.resultKeys[row.id]]===g.assayId))
   const orderSource={sampleIds,orderId,assays,resultChoices,requestId:randomUUID(),bench:Object.fromEntries(sampleIds.map(id=>[id,'']))}
   const draft=kind==='WATER'?{orderSource,sampleCode:samples[0].identification,waterResults:selected}:
    {orderSource,soilParameters:[...new Map(selected.map(row=>[row.id,row])).values()],soilSamples:samples.map(s=>({
     id:s.id,analyticalCode:s.identification,results:Object.fromEntries(groups.filter(g=>g.sampleId===s.id).flatMap(g=>g.rows.map(row=>[row.id,row.result]))),
    }))}
   if(i===2){
    expect(selected.map(r=>r.parameter)).toEqual(['Ca','Mg','Ca','Mg','SB','SB'])
    expect(selected.slice(-2).map(r=>r.result).sort()).toEqual(['3,20','4,20'])
   }else expect(selected.map(r=>r.result).sort()).toEqual(i?['0','7','Presente']:['0','< 0,01'])
   await db.$transaction(tx=>requireCurrentBench(tx,laboratoryId,kind,draft,true))
   const pdf=await renderReportPreview({kind,identification:name,draftData:draft},'Teste fictício')
   expect(pdf.length).toBeGreaterThan(1000)
   if(directory){
    await writeFile(directory+'/'+name+'.pdf',pdf)
    const view=await service.execute({actor},{action:'list',orderId})
    await writeFile(directory+'/'+name+'.json',JSON.stringify({view,draft,groups}))
   }
  }
 }finally{
  await db.stockMovement.deleteMany({where})
  await db.stockLot.deleteMany({where})
  await db.stockItem.deleteMany({where})
  await db.serviceOrder.updateMany({where,data:{contractedPackageId:null}})
  await db.benchRecord.deleteMany({where})
  await db.benchAssay.deleteMany({where})
  await db.sheetDraft.deleteMany({where})
  await db.benchPackage.deleteMany({where})
  await db.benchMethod.deleteMany({where})
  await db.sample.deleteMany({where})
  await db.serviceOrder.deleteMany({where})
  await db.laboratory.deleteMany({where:{id:laboratoryId}})
  await db.$disconnect()
 }
},240000)
