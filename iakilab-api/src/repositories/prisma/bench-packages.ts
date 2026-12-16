import { randomUUID } from 'node:crypto'
import type { PrismaClient } from '@prisma/client'
import { AppError } from '../../domain.js'
import { definitionSchema, matrix } from '../../use-cases/bench/calculation.js'
import { packageSchema, type PackageAssignment, type PackageDefinition } from '../../use-cases/bench/packages.js'
import { reportSampleKind } from '../../use-cases/reports/order-draft-source.js'
import { lockBenchSamples } from './lock-bench-samples.js'

const invalid = () => new AppError(422, 'BENCH_PACKAGE_INVALID')
const stale = () => new AppError(409, 'BENCH_REVISION_CONFLICT')

export function publishPackage(db: PrismaClient, laboratoryId: string, approvedBy: string, definition: PackageDefinition, previousId?: string) {
  return db.$transaction(async tx => {
    const previous = previousId && await tx.benchPackage.findFirst({ where: { laboratoryId, id:previousId } })
    if (previousId && !previous) throw invalid()
    if (previous && packageSchema.parse(previous.definition).matrix !== definition.matrix) throw invalid()
    const families = definition.items.flatMap(item=>item.familyId ? [item.familyId] : [])
    const candidates = await tx.benchMethod.findMany({where:{laboratoryId, familyId:{in:families}}})
    for (const item of definition.items) {
      if (!item.familyId) {
        if (item.parameters.length) throw invalid()
        continue
      }
      if (!candidates.some(method=>{
        if (method.familyId!==item.familyId) return false
        const d=definitionSchema.parse(method.definition)
        return matrix(d)===definition.matrix && (d.kind==='DIRECT' && d.reportPanel
          ? item.parameters.length>0 && item.parameters.every(p=>d.parameters.some(field=>field.key===p.key&&field.unit===p.unit&&(field.expression??'')===p.expression))
          : !item.parameters.length)
      })) throw invalid()
    }
    const familyId = previous ? previous.familyId : randomUUID()
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${familyId},0))`
    const latest = await tx.benchPackage.findFirst({where:{laboratoryId,familyId},orderBy:{version:'desc'}})
    if (latest?.id !== previousId) throw stale()
    return tx.benchPackage.create({data:{laboratoryId,approvedBy,definition,familyId,version:(latest?.version??0)+1}})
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
      if (matrix(d)!==definition.matrix || keys.length!==selected.length ||
          item.parameters.some(p=>p.required&&!keys.includes(p.key)) ||
          (d.kind==='DIRECT'&&d.reportPanel&&(!keys.length||item.parameters.some(p=>!d.parameters.some(f=>f.key===p.key&&f.unit===p.unit&&(f.expression??'')===p.expression))))) throw invalid()
      const key={laboratoryId,sampleId,familyId:method.familyId}
      const existing=await tx.benchAssay.findUnique({where:{laboratoryId_sampleId_familyId:key}})
      if (existing) {
        if (existing.packageId!==packageId || existing.methodId!==method.id ||
            existing.parameterKeys.join(',')!==keys.join(',')) throw stale()
        assignments.push(existing)
        continue
      }
      if (newer || method.stage!=='APPROVED' || (definition.validFrom && today<definition.validFrom) ||
          (definition.validUntil && today>definition.validUntil)) throw invalid()
      assignments.push(await tx.benchAssay.create({data:{...key,assignedBy,methodId:method.id,parameterKeys:keys,packageId}}))
    }
    return assignments
  })
}
