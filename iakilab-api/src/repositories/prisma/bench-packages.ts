import { matchesSheet, type DraftRef } from '../../use-cases/bench/drafts.js'
import {procedure,MissingProcedure} from '../../use-cases/bench/analytical.js'
import { benchFields } from '../../use-cases/bench/calculation.js'
import { requiredInputs, primaryKeys } from '../../use-cases/bench/soil-planning.js'
import { randomUUID } from 'node:crypto'
import type { PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import { definitionSchema, matrix } from '../../use-cases/bench/calculation.js'
import { isPrimary, compatible, packageSchema, type PackageAssignment, type PackageDefinition } from '../../use-cases/bench/packages.js'
import { reportSampleKind } from '../../use-cases/reports/order-draft-source.js'
import { lockBenchSamples } from './lock-bench-samples.js'

const invalid = () => new AppError(422, 'BENCH_PACKAGE_INVALID')
const stale = () => new AppError(409, 'BENCH_REVISION_CONFLICT')

export function publishPackage(db: PrismaClient, laboratoryId: string, approvedBy: string, definition: PackageDefinition, previousId?: string,draft?:DraftRef) {
  return db.$transaction(async tx => {
    if(draft){
      const saved=await tx.sheetDraft.findFirst({where:{laboratoryId,...draft,current:true,matrix:definition.matrix}})
      if(!saved)throw stale()
      if(!matchesSheet(saved.content,definition,previousId))throw invalid()
    }
    if(draft && (!definition.items.some(i=>i.required)||!definition.purpose||
      definition.items.some(i=>!i.parameters.length||i.parameters.some(p=>
        p.criterion?(!p.criterion.basis||!definition.context):(!p.noCriterionReason||p.reference!=='Sem comparação aplicável')))))throw invalid()
    const previous = previousId && await tx.benchPackage.findFirst({ where: { laboratoryId, id:previousId } })
    if (previousId && !previous) throw invalid()
    if (previous && packageSchema.parse(previous.definition).matrix !== definition.matrix) throw invalid()
    const families = definition.items.flatMap(item=>item.familyId ? [item.familyId] : [])
    const candidates = await tx.benchMethod.findMany({where:{laboratoryId, familyId:{in:families}}})
    for (const item of definition.items) {
      if (!item.familyId) {
        if (item.parameters.length||item.methodId) throw invalid()
        if(item.required)throw new MissingProcedure(item.name)
        continue
      }
      const eligible=candidates.filter(method=>{
        if (method.stage!=='APPROVED'||method.familyId!==item.familyId||(item.methodId&&method.id!==item.methodId))return false
        const d=definitionSchema.parse(method.definition)
        return matrix(d)===definition.matrix&&compatible(item,d)
      })
      if(eligible.length!==1)throw invalid()
      const approved=definitionSchema.parse(eligible[0].definition)
      for(const p of item.parameters){
        if(approved.kind==='DIRECT'&&approved.reportPanel){
          const code=procedure(approved,p)
          if(!code|| (p.key==='ph'&&/^(?:SME?WW\s*)?4500\s*[-–]?\s*B\b/i.test(code)) ||p.analyticalMethod&&p.analyticalMethod!==code)
            throw new MissingProcedure(approved.parameters.find(f=>f.key===p.key)?.label??p.key)
          p.analyticalMethod=code
        }else if(p.analyticalMethod)throw invalid()
      }
      if(item.parameters.length)item.methodId=eligible[0].id
    }
    const familyId = previous ? previous.familyId : randomUUID()
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${familyId},0))`
    const latest = await tx.benchPackage.findFirst({where:{laboratoryId,familyId},orderBy:{version:'desc'}})
    if (latest?.id !== previousId) throw stale()
    const published=await tx.benchPackage.create({data:{laboratoryId,approvedBy,definition,familyId,version:(latest?.version??0)+1}})
    if(draft){
      const closed=await tx.sheetDraft.updateMany({
        where:{laboratoryId,...draft,matrix:definition.matrix,current:true},
        data:{current:false,publishedId:published.id}
      })
      if(!closed.count)throw stale()
    }
    return published
  })
}

export function assignPackage(db: PrismaClient, laboratoryId:string, assignedBy:string, command:PackageAssignment) {
  return db.$transaction(async tx=>{
    const {packageId,orderId,sampleId,choices}=command
    await lockBenchSamples(tx,laboratoryId,[sampleId])
    const sample=await tx.sample.findFirst({where:{laboratoryId,id:sampleId,serviceOrderId:orderId,active:true,
      inspectionDecision:{in:['ACCEPTED','ACCEPTED_WITH_RESERVATION']}}})
    const pack=await tx.benchPackage.findFirst({where:{laboratoryId,id:packageId}})
    if (!sample || !pack) throw invalid()
    const definition=packageSchema.parse(pack.definition)
    if (reportSampleKind(sample.type)!==definition.matrix) throw invalid()
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${pack.familyId},0))`
    const newer=await tx.benchPackage.findFirst({where:{laboratoryId,familyId:pack.familyId,version:{gt:pack.version}}})
    const contracted=newer && await tx.serviceOrder.findFirst({where:{laboratoryId,id:orderId,contractedPackageId:packageId}})
    const ids=choices.map(choice=>choice.methodId)
    await tx.$queryRaw`SELECT id FROM "BenchMethod" WHERE "laboratoryId"=${laboratoryId}::uuid AND id=ANY(${ids}::uuid[]) ORDER BY id FOR UPDATE`
    const methods=await tx.benchMethod.findMany({where:{laboratoryId,id:{in:ids}}})
    if (new Set(methods.map(m=>m.familyId)).size!==choices.length ||
        methods.some(m=>!definition.items.some(item=>item.familyId===m.familyId))) throw invalid()
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date())
    const assignments=[]
    for (const item of definition.items) {
      const method=methods.find(m=>m.familyId===item.familyId)
      if (!method) {
        if (item.required) throw invalid()
        continue
      }
      const d=definitionSchema.parse(method.definition)
      const selected=choices.find(choice=>choice.methodId===method.id)!.parameterKeys
      const keys=item.parameters.filter(p=>selected.includes(p.key)).map(p=>p.key)
      if(item.parameters.some(p=>p.analyticalMethod&&procedure(d,p)!==p.analyticalMethod))throw invalid()
      if(matrix(d)!==definition.matrix || (item.methodId&&item.methodId!==method.id) ||
         keys.length!==selected.length || (item.parameters.length&&!keys.length) ||
         item.parameters.some(p=>p.required&&!keys.includes(p.key)) || !compatible(item,d))throw invalid()
      if(d.kind==='SOIL'&&keys.length&&definition.items.some(isPrimary)){
        const inputs=requiredInputs(keys,d.sodium)
        const complete=definition.items.some(source=>{
          if(!isPrimary(source))return false
          const candidate=methods.find(m=>m.familyId===source.familyId)
          const plan=choices.find(c=>c.methodId===candidate?.id)
          if(!candidate||!plan)return false
          const primary=definitionSchema.parse(candidate.definition)
          if(primary.kind!=='DIRECT'||primary.reportPanel!=='SOIL_PRIMARY')return false
          const fields=benchFields(d)
          return primaryKeys.every((key,i)=>{
            if(!inputs.has('soil'+i))return true
            const f=primary.parameters.find(p=>p.key===key)
            return plan.parameterKeys.includes(key)&&!!f&&[fields[i].unit,fields[i].alternativeUnit].includes(f.unit)
          })
        })
        if(!complete)throw new AppError(422,'BENCH_INPUT_MISSING')
      }
      const key={laboratoryId,sampleId,familyId:method.familyId}
      const existing=await tx.benchAssay.findUnique({where:{laboratoryId_sampleId_familyId:key}})
      if (existing) {
        if (existing.packageId!==packageId || existing.methodId!==method.id ||
            existing.parameterKeys.join(',')!==keys.join(',')) throw stale()
        assignments.push(existing)
        continue
      }
      if ((newer && !contracted) || method.stage!=='APPROVED' || (definition.validFrom && today<definition.validFrom) ||
          (definition.validUntil && today>definition.validUntil)) throw invalid()
      assignments.push(await tx.benchAssay.create({data:{...key,assignedBy,methodId:method.id,parameterKeys:keys,packageId}}))
    }
    return assignments
  })
}
