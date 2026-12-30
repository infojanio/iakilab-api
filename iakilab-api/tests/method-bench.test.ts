import { PrismaDashboardRepository } from '../src/repositories/prisma/prisma-dashboard-repository.js'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { expect, it, vi } from 'vitest'
import { calculateBench, definitionSchema, readingsSchema, templates, type Readings } from '../src/use-cases/bench/calculation.js'
import { PrismaBenchRepository } from '../src/repositories/prisma/prisma-bench-repository.js'
import { benchProjection, requireCurrentBench } from '../src/repositories/prisma/current-bench.js'
import { benchFieldReadings } from '../src/repositories/prisma/bench-field-readings.js'

import { ManageBenchUseCase } from '../src/use-cases/bench/manage-bench.js'
import { AuthService } from '../src/use-cases/auth/auth-service.js'
import type { AuthRepository } from '../src/repositories/prisma/Iprisma/auth-repository.js'
import type { BenchRepository } from '../src/repositories/prisma/Iprisma/bench-repository.js'
import type { Actor } from '../src/domain.js'

const readings=(cells:Record<string,string>):Readings=>({cells,date:'2026-12-08',notes:'Fictício'})

it('restringe a gestão de métodos e a consulta ao laboratório autorizado',async()=>{
  const lab=randomUUID()
  const otherLab=randomUUID()
  const actor:Actor={sessionId:randomUUID(),laboratoryId:lab,role:'ANALISTA',
    user:{id:randomUUID(),name:'Analista fictício',email:'analista@example.com',passwordHash:'',globalRole:'USER',active:true}}
  const laboratory=vi.fn(async()=>({active:true}))
  const methods=vi.fn(async()=>[])
  const changeMethod=vi.fn(async()=>({}))
  const assign=vi.fn(async()=>({}))
  const auth=new AuthService({laboratory} as unknown as AuthRepository)
  const useCase=new ManageBenchUseCase(auth,{methods,changeMethod,assign,packages:async()=>[]} as unknown as BenchRepository)
  const definition=templates[0]
  const id=randomUUID()
  const revision=1
  const input=readings({})
  const commands=[
    {action:'create',definition,reason:'Teste'},
    {action:'configure',id,revision,definition,reason:'Teste'},
    {action:'submit-document',id,revision},
    {action:'simulate',definition,readings:input},
    {action:'submit',id,revision,readings:input,expected:{}},
    {action:'approve',id,revision},
    {action:'archive',id,revision},
  ] as const
  for(const command of commands)
    await expect(useCase.execute({actor},command)).rejects.toMatchObject({status:403,code:'ROLE_NOT_ALLOWED'})
  expect(changeMethod).not.toHaveBeenCalled()
  await expect(useCase.execute({actor,laboratoryId:otherLab},{action:'list'})).rejects.toMatchObject({status:403})
  expect(methods).not.toHaveBeenCalled()
  await expect(useCase.execute({actor},{action:'list'})).resolves.toMatchObject({canManage:false})
  expect(methods).toHaveBeenCalledWith(lab)
  const orderId=randomUUID()
  const sampleId=randomUUID()
  await useCase.execute({actor},{action:'assign',orderId,sampleId,methodId:id})
  expect(assign).toHaveBeenCalledWith(lab,actor.user.id,orderId,[sampleId],id)
  const admin:Actor={...actor,role:'ADMIN',laboratoryId:otherLab}
  await expect(useCase.execute({actor:admin},{action:'list'})).resolves.toMatchObject({canManage:true})
  expect(methods).toHaveBeenLastCalledWith(otherLab)
  await useCase.execute({actor:admin},commands[0])
  expect(changeMethod).toHaveBeenCalledWith(otherLab,actor.user.id,commands[0],expect.any(Function),expect.any(Function))
})

it('aceita Ausente na simulação e na ficha bacteriológica sem exigir unidade',()=>{
  const panel=templates.find(method=>method.kind==='DIRECT'&&method.reportPanel==='TREATED_WATER')!
  const input=readings({ecoli:'Ausente'})
  expect(calculateBench(panel,input,['ecoli'],true)).toMatchObject({errors:{},missing:[],results:[{display:'Ausente'}]})
  expect(calculateBench(panel,input,['ecoli']).missing).toEqual(['ecoli'])
  const result=calculateBench(panel,{...input,details:{ecoli:{method:'Método fictício',unit:'',date:input.date,origin:'BENCH'}}},['ecoli'])
  expect(result).toMatchObject({errors:{},missing:[],results:[{display:'Ausente',unit:'',group:'BACTERIOLOGICAL'}]})
  expect(calculateBench(panel,readings({ph:'Ausente'}),['ph'],true).errors.ph).toBeTruthy()
})

it('identifica medições pelo ponto, fração de cloro e vínculo com a amostra',()=>{
  const stop={id:randomUUID(),fieldRecord:{measurements:[
    {sampleId:'A',parameter:'Cloro residual livre',value:'0',unit:'mg/L',measuredAt:'2026-12-10T03:00:00Z'},
    {sampleId:'A',parameter:'Cloro residual total',value:'1,26',unit:'mg/L',measuredAt:'2026-12-10T03:00:00Z'},
    {sampleId:'B',parameter:'Temperatura',value:'28',unit:'°C',measuredAt:'2026-12-10T03:00:00Z'},
  ]}}
  expect(benchFieldReadings('A',[{stop},{stop}]).map(row=>[row.key,row.value])).toEqual([['freeChlorine','0'],['totalChlorine','1,26']])
  expect(benchFieldReadings('B',[{stop}])[0]).toMatchObject({key:'waterTemperature',value:'28',date:'2026-12-10'})
})

it('protege a leitura qualificada e calcula solo e pigmentos pelas regras da versão',()=>{
  const [water,soil,pigments]=templates
  const direct=calculateBench(water,readings({ph:'< 0,01',conductivity:'20,1'}))
  expect(direct.results.map(row=>row.display)).toEqual(['< 0,01','20,10'])
  if (soil.kind!=='SOIL'||pigments.kind!=='PIGMENTS') throw Error('Modelos incorretos')
  const chemistry=readings({soil0:'1',soil1:'0',soil2:'391 mg/dm³',soil4:'1',soil5:'0'})
  const noSodium=calculateBench({...soil,sodium:false,massUnits:true},chemistry)
  expect(noSodium.results.find(row=>row.label==='SB')?.display).toBe('2,00')
  expect(noSodium.results.find(row=>row.label==='Ca / Mg')?.display).toBe('Não calculável')
  expect(calculateBench({...soil,massUnits:true},chemistry).missing).toContain('soil3')
  expect(calculateBench(soil,readings({soil3:'1 mg/cm³'})).errors.soil3).toBeTruthy()
  const spectra={before664:'0,2',before750:'0,01',after665:'0,1',after750:'0,01',volume:'1000',extract:'3',path:'1',factor:'2'}
  expect(calculateBench(pigments,readings(spectra)).results[0].display).toBe('16,02')
  expect(calculateBench(pigments,readings({...spectra,factor:''})).missing).toContain('factor')
  expect(calculateBench(pigments,readings({...spectra,before664:'0,01'})).blocked).toBe(true)
})

it.skipIf(process.env.RUN_POSTGRES_TESTS!=='true')('fixa versões e aplica a revisão à amostra correta sem escrita parcial',async()=>{
  const url=new URL(process.env.DATABASE_URL??'')
  if (!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||url.pathname!=='/iakilab_test')
    throw Error('Use PostgreSQL local exclusivo iakilab_test.')
  const db=new PrismaClient()
  const repo=new PrismaBenchRepository(db)
  const labs=[randomUUID(),randomUUID()]
  const [lab,other]=labs
  const actor=randomUUID()
  const definition=templates[0]
  if (definition.kind!=='DIRECT') throw Error('Modelo incorreto')
  const values=readings({ph:'7,1',conductivity:'99,5'})
  const evidence=()=>calculateBench(definition,values)
  try {
    await db.laboratory.createMany({data:labs.map(id=>({id,name:id,slug:id}))})
    const order=await db.serviceOrder.create({data:{laboratoryId:lab,number:'BANCADA',operationalClosedAt:new Date()}})
    const samples=await Promise.all((['ACCEPTED','ACCEPTED_WITH_RESERVATION','REJECTED'] as const).map((decision,index)=>db.sample.create({
      data:{laboratoryId:lab,serviceOrderId:order.id,type:'Água',origin:'Entrega',status:'Recebida',identification:'A'+index,
        collectedAt:new Date(),receivedAt:new Date(),receivedById:actor,receivedByName:'Analista',arrivalCondition:'Íntegra',inspectionDecision:decision,inspectionReason:index?'Divergência fictícia':null},
    })))
    const draft=await repo.changeMethod(lab,actor,{action:'create',definition,reason:'Homologação'},evidence)
    const isolated=await repo.changeMethod(other,actor,{action:'create',definition:{...definition,decimals:3},reason:'Homologação'},evidence)
    expect((await repo.methods(lab)).map(row=>row.id)).toEqual([draft.id])
    expect((await repo.methods(other))[0].id).toBe(isolated.id)
    const review=await repo.changeMethod(lab,actor,{action:'submit',id:draft.id,revision:1,readings:values,expected:{}},evidence)
    const approved=await repo.changeMethod(lab,actor,{action:'approve',id:draft.id,revision:review.revision},evidence)
    const metrics=new PrismaDashboardRepository(db)
    const queue=async (id=lab)=>(await metrics.metrics(id)).overview.bench
    expect(await queue()).toEqual({unassigned:2,fill:0,review:0})
    expect(await queue(other)).toEqual({unassigned:0,fill:0,review:0})
    const assays=await Promise.all(samples.slice(0,2).map(async sample=>{
      await repo.assign(lab,actor,order.id,sample.id,approved.id)
      return db.benchAssay.findFirstOrThrow({where:{laboratoryId:lab,sampleId:sample.id}})
    }))
    await expect(repo.assign(lab,actor,order.id,samples[2].id,approved.id)).rejects.toMatchObject({code:'BENCH_ASSIGNMENT'})
    await expect(repo.assign(lab,actor,order.id,samples[0].id,isolated.id)).rejects.toMatchObject({code:'RECORD_NOT_FOUND'})
    expect(await queue()).toEqual({unassigned:0,fill:2,review:0})
    const staged=assays.map((assay,index)=>({assayId:assay.id,sampleId:assay.sampleId,revision:0,
      readings:readings({ph:index?'8,2':'7,1',conductivity:'101,5'})})).reverse()
    const calculator=(_:unknown,input:Readings)=>calculateBench(definition,input)
    const invalid=structuredClone(staged)
    invalid[0].readings.cells.ph='inválido'
    await expect(repo.batch(lab,actor,order.id,invalid,true,calculator)).resolves.toMatchObject({saved:false})
    expect(await db.benchRecord.count({where:{laboratoryId:lab}})).toBe(0)
    await expect(repo.batch(lab,actor,order.id,staged,true,calculator)).resolves.toMatchObject({saved:true})
    await expect(repo.batch(lab,actor,order.id,staged,true,calculator)).rejects.toMatchObject({code:'BENCH_REVISION_CONFLICT'})
    const first=assays[0]
    await repo.review(lab,actor,order.id,first.id,1,'submit')
    expect(await queue()).toEqual({unassigned:0,fill:1,review:1})
    await repo.review(lab,actor,order.id,first.id,2,'return','Conferir leitura')
    expect(await queue()).toEqual({unassigned:0,fill:2,review:0})
    await repo.review(lab,actor,order.id,first.id,3,'submit')
    await repo.review(lab,actor,order.id,first.id,4,'approve')
    expect(await queue()).toEqual({unassigned:0,fill:1,review:0})
    const version=await repo.changeMethod(lab,actor,{action:'create',definition:{...definition,decimals:3},previousId:approved.id,reason:'Outra precisão'},evidence)
    expect(version.version).toBe(2)
    const [projection]=await benchProjection(db,lab,order.id,[first.sampleId])
    expect(projection.rows.find(row=>row.parameter==='pH')?.result).toBe('7,10')
    const source={orderId:order.id,sampleIds:[first.sampleId],bench:{},assays:{[first.id]:{
      revision:projection.revision,sampleId:first.sampleId,methodId:approved.id,methodVersion:1,
    }}}
    const snapshot={sampleCode:samples[0].identification,orderSource:source,waterResults:projection.rows.map(row=>({...row,group:'PHYSICOCHEMICAL'}))}
    await expect(db.$transaction(tx=>requireCurrentBench(tx,lab,'WATER',snapshot,true))).resolves.toEqual(new Set([first.sampleId]))
    await repo.batch(lab,actor,order.id,[{...staged.find(row=>row.assayId===first.id)!,revision:5,readings:readings({ph:'7,4',conductivity:'101,5'})}],true,calculator)
    await expect(db.$transaction(tx=>requireCurrentBench(tx,lab,'WATER',snapshot,true))).rejects.toMatchObject({code:'REPORT_BENCH_CHANGED'})
  } finally {
    await db.benchRecord.deleteMany({where:{laboratoryId:{in:labs}}})
    await db.benchAssay.deleteMany({where:{laboratoryId:{in:labs}}})
    await db.benchMethod.deleteMany({where:{laboratoryId:{in:labs}}})
    await db.sample.deleteMany({where:{laboratoryId:{in:labs}}})
    await db.serviceOrder.deleteMany({where:{laboratoryId:{in:labs}}})
    await db.laboratory.deleteMany({where:{id:{in:labs}}})
    await db.$disconnect()
  }
},30_000)

it.skipIf(process.env.RUN_POSTGRES_TESTS!=='true')('transporta o painel de água tratada e mantém cloro livre, cloro total e temperatura distintos',async()=>{
  const url=new URL(process.env.DATABASE_URL??'')
  if (!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||url.pathname!=='/iakilab_test')
    throw Error('Use PostgreSQL local exclusivo iakilab_test.')
  const {renderReportPreview,renderReportPdf}=await import('../src/lib/render-report-pdf.js')
  const {PDFDocument}=await import('pdf-lib')
  const db=new PrismaClient()
  const repo=new PrismaBenchRepository(db)
  const lab=randomUUID()
  const actor=randomUUID()
  const definition=templates.find(item=>item.kind==='DIRECT'&&item.reportPanel==='TREATED_WATER')
  if(!definition||definition.kind!=='DIRECT')throw Error('Modelo de água tratada ausente')
  try {
    await db.laboratory.create({data:{id:lab,slug:lab,name:'Laboratório fictício'}})
    const order=await db.serviceOrder.create({data:{laboratoryId:lab,number:'000796',operationalClosedAt:new Date()}})
    const samples=await Promise.all(['A001','A002'].map(identification=>db.sample.create({data:{
      laboratoryId:lab,serviceOrderId:order.id,identification,type:'Água tratada',origin:'Entrega',
      status:'Recebida',inspectionDecision:'ACCEPTED',collectedAt:new Date(),receivedAt:new Date(),
      receivedById:actor,receivedByName:'Analista',arrivalCondition:'Íntegra',
    }})))
    const method=await db.benchMethod.create({data:{laboratoryId:lab,familyId:randomUUID(),version:1,stage:'APPROVED',
      definition,reason:'Painel fictício',authorId:actor}})
    const keys=definition.parameters.filter(field=>field.required).map(field=>field.key)
    expect(keys).toHaveLength(25)
    const assign=()=>repo.assign(lab,actor,order.id,[samples[0].id],method.id,keys)
    expect(await assign()).toEqual(await assign())
    const full=await db.benchAssay.findFirstOrThrow({where:{sampleId:samples[0].id}})
    const trio=['freeChlorine','totalChlorine','waterTemperature']
    await repo.assign(lab,actor,order.id,[samples[1].id],method.id,trio)
    const small=await db.benchAssay.findFirstOrThrow({where:{sampleId:samples[1].id}})
    const values:Record<string,string>={freeChlorine:'< 0,01',totalChlorine:'1,26',waterTemperature:'27,5',fluoride:'Não realizado'}
    const makeReadings=(selected:string[]):Readings=>({
      cells:Object.fromEntries(definition.parameters.filter(field=>selected.includes(field.key)).map(field=>
       [field.key,values[field.key]??(field.group==='BACTERIOLOGICAL'?'Ausente':'0')])),
      details:Object.fromEntries(definition.parameters.filter(field=>selected.includes(field.key)).map(field=>[field.key,{
        method:field.key==='fluoride'?'':'Procedimento fictício '+field.key,unit:field.unit,date:field.key==='fluoride'?'':'2026-12-10',
        origin:'BENCH' as const,...(field.key==='fluoride'&&{reason:'Dispensa fictícia aprovada'}),
      }])),
      notes:'Fictício',date:'',
    })
    const calculate=(_:unknown,input:Readings,selected?:string[])=>calculateBench(definition,input,selected)
    const rows=[{assayId:full.id,sampleId:full.sampleId,revision:0,readings:makeReadings(keys)},
      {assayId:small.id,sampleId:small.sampleId,revision:0,readings:makeReadings(trio)}]
    await expect(repo.batch(lab,actor,order.id,rows,true,calculate)).resolves.toMatchObject({saved:true})
    expect(await db.benchRecord.count({where:{laboratoryId:lab,stage:'DRAFT'}})).toBe(2)
    for(const row of rows){
      await repo.review(lab,actor,order.id,row.assayId,1,'submit')
      await repo.review(lab,actor,order.id,row.assayId,2,'approve')
    }
    const [group]=await benchProjection(db,lab,order.id,[full.sampleId])
    const [chlorine]=await benchProjection(db,lab,order.id,[small.sampleId])
    expect(chlorine.rows.map(row=>[row.parameterKey,row.result])).toEqual(trio.map(key=>[key,values[key]]))
    expect(group.rows.filter(row=>row.group==='PHYSICOCHEMICAL')).toHaveLength(22)
    expect(group.rows.filter(row=>row.group==='BACTERIOLOGICAL').map(row=>row.result)).toEqual(['Ausente','Ausente','Ausente'])
    expect(group.rows.find(row=>row.parameterKey==='fluoride')).toMatchObject({result:'Não realizado',disposition:'Dispensa fictícia aprovada'})
    const waterResults=group.rows.map(row=>({...row,reference:row.reference??''}))
    const draft={sampleCode:'A001',waterResults,orderSource:{
      orderId:order.id,requestId:randomUUID(),sampleIds:[full.sampleId],bench:{[full.sampleId]:'Aprovado'},
      assays:{[group.assayId]:{sampleId:group.sampleId,methodId:group.methodId,methodVersion:group.methodVersion,revision:group.revision}},
    }}
    await db.$transaction(tx=>requireCurrentBench(tx,lab,'WATER',draft,true))
    await expect(db.$transaction(tx=>requireCurrentBench(tx,randomUUID(),'WATER',draft,true))).rejects.toMatchObject({code:'REPORT_BENCH_CHANGED'})
    const preview=await renderReportPreview({kind:'WATER',identification:'796/2026',draftData:draft},'Laboratório fictício')
    expect((await PDFDocument.load(preview)).getPageCount()).toBeGreaterThan(1)
    if(process.env.IAKI_WATER_PANEL_PDF_TEST_PATH) {
      const {writeFile}=await import('node:fs/promises')
      await writeFile(process.env.IAKI_WATER_PANEL_PDF_TEST_PATH,preview,{mode:0o600})
    }
    if(process.env.TEST_A1_DIRECTORY) {
      const {PdfA1}=await import('../src/lib/pdf-a1.js')
      const {join}=await import('node:path')
      const directory=process.env.TEST_A1_DIRECTORY
      const signer=new PdfA1({python:process.env.TEST_A1_PYTHON??'python3',trustRoot:join(directory,'root.pem'),
        certificate:join(directory,'signer.p12'),passwordFile:join(directory,'password')})
      const bytes=await renderReportPdf({kind:'WATER',identification:'796/2026',draftData:draft},'Laboratório fictício',
        new URL('http://localhost/verify?code=TESTE-796'))
      const signed=await signer.signAndVerify(bytes)
      await signer.verify(signed)
      if(process.env.IAKI_WATER_PANEL_SIGNED_TEST_PATH) {
        const {writeFile}=await import('node:fs/promises')
        await writeFile(process.env.IAKI_WATER_PANEL_SIGNED_TEST_PATH,signed,{mode:0o600})
      }
    }
    await repo.batch(lab,actor,order.id,[{...rows[0],revision:3,readings:{...rows[0].readings,notes:'Revisão posterior'}}],true,calculate)
    await expect(db.$transaction(tx=>requireCurrentBench(tx,lab,'WATER',draft,true))).rejects.toMatchObject({code:'REPORT_BENCH_CHANGED'})
  } finally {
    await db.benchRecord.deleteMany({where:{laboratoryId:lab}})
    await db.benchAssay.deleteMany({where:{laboratoryId:lab}})
    await db.benchMethod.deleteMany({where:{laboratoryId:lab}})
    await db.sample.deleteMany({where:{laboratoryId:lab}})
    await db.serviceOrder.deleteMany({where:{laboratoryId:lab}})
    await db.laboratory.deleteMany({where:{id:lab}})
    await db.$disconnect()
  }
},60_000)

it('mantém a precisão de K e gera duas apresentações só com a regra configurada',()=>{
  const template=templates.find(method=>method.kind==='DIRECT'&&method.reportPanel==='SOIL_PRIMARY')
  if(!template||template.kind!=='DIRECT')throw Error('Modelo de solo ausente')
  const method={...template,parameters:template.parameters.map(field=>({...field,dualUnit:field.key==='soil-9'}))}
  const input:Readings={...readings({'soil-9':'39,1','soil-11':'0','soil-14':'< 0,01'}),details:Object.fromEntries(
    [['soil-9','mg/dm³'],['soil-11','%'],['soil-14','%']].map(([key,unit])=>[key,{unit,method:'Método fictício',date:'2026-12-10',origin:'BENCH'}]),
  )}
  const result=calculateBench(method,input,['soil-9','soil-11','soil-14'])
  expect(result.errors).toEqual({})
  expect(result.results.map(row=>[row.key,row.display,row.unit])).toEqual([
    ['soil-10','39,1','mg/dm³'],['soil-9','0,100','cmolc/dm³'],['soil-11','0','%'],['soil-14','< 0,01','%'],
  ])
  expect(result.memory).toMatchObject({conversions:[{originalUnit:'mg/dm³',factor:'÷ 391',decimals:3}]})
})

it('aceita o painel Solo completo com parâmetro novo e mantém as duas unidades de K distintas',()=>{
  const template=templates.find(method=>method.kind==='DIRECT'&&method.reportPanel==='SOIL_PRIMARY')
  if(!template||template.kind!=='DIRECT')throw Error('Modelo de solo ausente')
  const method=definitionSchema.parse({...template,parameters:[
    ...template.parameters.map(field=>field.key==='soil-9'?{...field,dualUnit:true}:field),
    {key:'local',label:'Proporção local',unit:'',required:false},
  ]})
  const fullInput=readings(Object.fromEntries(template.parameters.map(field=>[field.key,'1'])))
  expect(readingsSchema.safeParse(fullInput).success).toBe(true)
  const input=readings({'soil-9':'0,1','soil-10':'40',local:'2'})
  const result=calculateBench(method,{...input,details:{
    'soil-9':{method:'Método fictício',unit:'cmolc/dm³',date:input.date,origin:'BENCH'},
    'soil-10':{method:'Método fictício',unit:'mg/dm³',date:input.date,origin:'BENCH'},
    local:{method:'Método fictício',unit:'',date:input.date,origin:'BENCH'},
  }},Object.keys(input.cells))
  expect(result).toMatchObject({errors:{},missing:[]})
  expect(result.results.map(row=>[row.key,row.display])).toEqual([
    ['soil-9','0,1'],['soil-10','40'],['local','2'],
  ])
})

it('valida o vínculo ao solo primário e reproduz o caso conhecido com Na',async()=>{
  const {soilPrimarySource}=await import('../src/use-cases/bench/soil-source.js')
  const primary=templates.find(method=>method.kind==='DIRECT'&&method.reportPanel==='SOIL_PRIMARY')!
  const fertility=templates.find(method=>method.kind==='SOIL')
  if(!fertility||fertility.kind!=='SOIL')throw Error('Método de fertilidade ausente')
  const pins={assayId:randomUUID(),revision:3}
  const values={'soil-2':'2,50','soil-3':'1,40','soil-9':'2,20','soil-35':'276','soil-6':'4,00','soil-5':'2,00'}
  const input:Readings={...readings(values),details:Object.fromEntries(Object.keys(values).map(key=>[key,{
    method:'Método fictício',unit:key==='soil-35'?'mg/dm³':'cmolc/dm³',date:'2026-12-10',origin:'BENCH',
  }]))}
  const origin={id:pins.assayId,sampleId:'A',revision:3,method:{definition:primary},records:[{stage:'APPROVED',snapshot:{original:input}}]}
  expect(soilPrimarySource([origin],'B',pins,true)).toBeUndefined()
  expect(soilPrimarySource([{...origin,revision:4}],'A',pins,true)).toBeUndefined()
  const draft=[{...origin,records:[{...origin.records[0],stage:'DRAFT'}]}]
  expect(soilPrimarySource(draft,'A',pins,true)).toBeUndefined()
  expect(soilPrimarySource(draft,'A',pins,false)?.stage).toBe('DRAFT')
  const cells=soilPrimarySource([origin],'A',pins,true)!.cells
  const results=calculateBench({...fertility,massUnits:true},readings(cells)).results
  expect(results.map(row=>row.display)).toEqual(['7,30','11,30','9,30','64,60','21,51','22,12','12,39','19,47','35,40','3,90','1,79'])
  expect(results.at(-1)?.unit).toBe('')
  expect(calculateBench({...fertility,massUnits:true,sodium:false},readings(cells)).results[0].display).toBe('6,10')
  expect(calculateBench({...fertility,massUnits:true},readings({...cells,soil3:''})).missing).toContain('soil3')
})

it.skipIf(process.env.RUN_POSTGRES_TESTS!=='true')('projeta duas profundidades de solo e invalida o indicador quando muda a revisão primária',async()=>{
  const url=new URL(process.env.DATABASE_URL??'')
  if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||url.pathname!=='/iakilab_test')throw Error('Use iakilab_test local')
  const db=new PrismaClient(),repo=new PrismaBenchRepository(db),lab=randomUUID(),actor=randomUUID()
  const primary=templates.find(method=>method.kind==='DIRECT'&&method.reportPanel==='SOIL_PRIMARY')!
  const base=templates.find(method=>method.kind==='SOIL')
  if(!base||base.kind!=='SOIL')throw Error('Método de fertilidade ausente')
  const fertility={...base,massUnits:true}
  try {
    await db.laboratory.create({data:{id:lab,slug:lab,name:'Laboratório fictício'}})
    const order=await db.serviceOrder.create({data:{laboratoryId:lab,number:'SOLO',operationalClosedAt:new Date()}})
    const samples=await Promise.all(['0–20 cm','20–40 cm'].map((depth,index)=>db.sample.create({data:{
      laboratoryId:lab,serviceOrderId:order.id,identification:'SOLO-0'+index,type:'Solo',origin:'Entrega',status:'Recebida',depth,
      inspectionDecision:'ACCEPTED',collectedAt:new Date(),receivedAt:new Date(),receivedById:actor,receivedByName:'Analista',arrivalCondition:'Íntegra',
    }})))
    const install=(definition:typeof primary)=>db.benchMethod.create({data:{laboratoryId:lab,familyId:randomUUID(),version:1,
      definition,stage:'APPROVED',reason:'Homologação fictícia',authorId:actor}})
    const [direct,indices]=await Promise.all([install(primary),install(fertility)])
    const ids=samples.map(row=>row.id),keys=['soil-2','soil-3','soil-9','soil-35','soil-6','soil-5']
    await repo.assign(lab,actor,order.id,ids,direct.id,keys)
    await repo.assign(lab,actor,order.id,ids[0],indices.id)
    const assays=await db.benchAssay.findMany({where:{laboratoryId:lab}})
    const primaryRows=ids.map((id,index)=>({sampleId:id,assayId:assays.find(row=>row.methodId===direct.id&&row.sampleId===id)!.id,revision:0,
      readings:{...readings(Object.fromEntries(keys.map((key,i)=>[key,[index?'3,00':'2,50','1,40','2,20','276','4,00','2,00'][i]]))),
        details:Object.fromEntries(keys.map(key=>[key,{method:'Método fictício',unit:key==='soil-35'?'mg/dm³':'cmolc/dm³',date:'2026-12-10',origin:'BENCH' as const}]))}}))
    const calcPrimary=(_:unknown,input:Readings,selected?:string[])=>calculateBench(primary,input,selected)
    expect(await repo.batch(lab,actor,order.id,primaryRows,true,calcPrimary)).toMatchObject({saved:true})
    for(const row of primaryRows){
      await repo.review(lab,actor,order.id,row.assayId,1,'submit')
      await repo.review(lab,actor,order.id,row.assayId,2,'approve')
    }
    const assay=assays.find(row=>row.methodId===indices.id)!
    const linked={...readings({soil0:'99'}),soilSource:{assayId:primaryRows[0].assayId,revision:3}}
    const indicators=await repo.batch(lab,actor,order.id,[{assayId:assay.id,sampleId:ids[0],revision:0,readings:linked}],
      true,(_,input)=>calculateBench(fertility,input))
    expect(indicators).toMatchObject({saved:true,rows:[{calculation:{results:expect.arrayContaining([expect.objectContaining({label:'SB',display:'7,30'})])}}]})
    await repo.review(lab,actor,order.id,assay.id,1,'submit')
    await repo.review(lab,actor,order.id,assay.id,2,'approve')
    const groups=await benchProjection(db,lab,order.id,ids)
    expect(groups).toHaveLength(3)
    expect(groups.every(group=>group.approved)).toBe(true)
    const parameters=Array.from(new Map(groups.flatMap(group=>group.rows.map(row=>[row.id,{...row,reference:''}] as const))).values())
    const draft={soilParameters:parameters,soilSamples:samples.map(sample=>({
      id:sample.id,analyticalCode:sample.identification,identification:sample.identification,depth:sample.depth,
      results:Object.fromEntries(groups.filter(group=>group.sampleId===sample.id).flatMap(group=>group.rows.map(row=>[row.id,row.result]))),
    })),orderSource:{orderId:order.id,requestId:randomUUID(),sampleIds:ids,bench:{},
      assays:Object.fromEntries(groups.map(row=>[row.assayId,{sampleId:row.sampleId,methodId:row.methodId,methodVersion:row.methodVersion,revision:row.revision}]))}}
    await db.$transaction(tx=>requireCurrentBench(tx,lab,'SOIL',draft,true))
    const {renderReportPreview}=await import('../src/lib/render-report-pdf.js')
    const pdf=await renderReportPreview({kind:'SOIL',identification:'TESTE-SOLO',draftData:draft},'Laboratório fictício')
    expect(pdf.subarray(0,4).toString()).toBe('%PDF')
    if(process.env.IAKI_SOIL_PANEL_TEST_PDF){
      const {writeFile}=await import('node:fs/promises')
      await writeFile(process.env.IAKI_SOIL_PANEL_TEST_PDF,pdf)
    }
    const row=primaryRows[0]
    await repo.batch(lab,actor,order.id,[{...row,revision:3,readings:{...row.readings,notes:'Revisão posterior'}}],true,calcPrimary)
    expect((await benchProjection(db,lab,order.id,ids)).find(item=>item.assayId===assay.id)?.approved).toBe(false)
    await expect(db.$transaction(tx=>requireCurrentBench(tx,lab,'SOIL',draft,true))).rejects.toMatchObject({code:'REPORT_BENCH_CHANGED'})
  } finally {
    await db.benchRecord.deleteMany({where:{laboratoryId:lab}})
    await db.benchAssay.deleteMany({where:{laboratoryId:lab}})
    await db.benchMethod.deleteMany({where:{laboratoryId:lab}})
    await db.sample.deleteMany({where:{laboratoryId:lab}})
    await db.serviceOrder.deleteMany({where:{laboratoryId:lab}})
    await db.laboratory.deleteMany({where:{id:lab}})
    await db.$disconnect()
  }
},90_000)
