import { draftRef, listDrafts, saveDraft } from './drafts.js'
import { library } from './library.js'
import { packageSchema, assignPackage, serviceFields } from './packages.js'
import { z } from 'zod'
import { AppError } from '../../domain.js'
import type { BenchRepository, MethodChange } from '../../repositories/prisma/Iprisma/bench-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { requireLaboratoryAdmin, type Scope } from '../laboratory/scope.js'
import { benchFields, calculateBench, definitionSchema, maxBenchParameters, readingsSchema, requireComplete } from './calculation.js'

const id = z.uuid()
const revision = z.number().int().min(1)
const reason = z.string().trim().min(1).max(2000)
const method = z.object({id,revision})
export const benchCommand = z.discriminatedUnion('action', [
  listDrafts, saveDraft,
  z.strictObject({action:z.literal('publish-package'),draft:draftRef.optional(),definition:packageSchema,previousId:id.optional()}),
  assignPackage,
  z.object({action:z.literal('create'), definition:definitionSchema, reason, previousId:id.optional()}),
  method.extend({action:z.literal('configure'),definition:definitionSchema,reason}),
  method.extend({action:z.literal('submit-document')}).strict(),
  method.extend({action:z.literal('submit'),readings:readingsSchema,expected:z.record(z.string().max(40),z.string().max(60))}),
  method.extend({action:z.enum(['approve','archive'])}),
  z.object({action:z.literal('simulate'),definition:definitionSchema,readings:readingsSchema}),
  z.object({action:z.literal('projection'),orderId:id,sampleIds:z.array(id).min(1).max(100)}),
  z.object({action:z.literal('assign'),orderId:id,sampleId:id,methodId:id}),
  z.object({action:z.literal('assign-panel'),orderId:id,sampleIds:z.array(id).min(1).max(40),
    methodId:id,parameterKeys:z.array(z.string().max(40)).min(1).max(maxBenchParameters)}),
  z.object({action:z.enum(['preview','save']),orderId:id,rows:z.array(z.object({
    assayId:id,sampleId:id,revision:z.number().int().min(0),readings:readingsSchema,
  })).min(1).max(40).refine(rows=>new Set(rows.map(row=>row.assayId)).size===rows.length)}),
  z.strictObject({
    action:z.literal('submit-batch'), orderId:id, methodId:id,
    rows:z.array(z.strictObject({assayId:id,sampleId:id,revision})).min(1).max(40)
      .refine(rows=>new Set(rows.map(r=>r.assayId.toLowerCase())).size===rows.length),
    note:reason.optional(),
  }),
  z.object({action:z.literal('review'),orderId:id,assayId:id,revision,decision:z.enum(['submit','approve','return']),note:reason.optional()})
    .refine(row=>row.decision!=='return'||Boolean(row.note)),
])

export class ManageBenchUseCase {
  constructor(private auth:AuthService,private repository:BenchRepository) {}

  async execute(scope:Scope, command:z.infer<typeof benchCommand>|{action:'list';orderId?:string;versions?:'all'}) {
    const lab=await this.auth.tenant(scope.actor,scope.laboratoryId)
    const actor=scope.actor.user.id
    const calculate=(method:{definition:unknown},readings:Parameters<typeof calculateBench>[1],parameterKeys?:string[],configuring=false)=>
      calculateBench(definitionSchema.parse(method.definition),readings,parameterKeys,configuring)
    switch(command.action) {
      case 'list': {
        const [methods,packages,order]=await Promise.all([this.repository.methods(lab),this.repository.packages(lab,command.versions),
          command.orderId?this.repository.workspace(lab,command.orderId):undefined])
        return {packages,templates:library.map(definition=>({definition,fields:benchFields(definition),serviceFields:serviceFields(definition)})),
          methods:methods.map(method=>{
            const definition=definitionSchema.parse(method.definition)
            return {...method,fields:benchFields(definition),serviceFields:serviceFields(definition)}
          }),
          order,canReview:scope.actor.role!=='ANALISTA',canManage:scope.actor.role!=='ANALISTA'}
      }
      case 'sheet-drafts':
        requireLaboratoryAdmin(scope)
        return this.repository.sheetDrafts(lab,command.matrix,command.id)
      case 'save-sheet':
        requireLaboratoryAdmin(scope)
        return this.repository.saveSheet(lab,actor,command)
      case 'publish-package':
        requireLaboratoryAdmin(scope)
        return this.repository.publishPackage(lab,actor,command.definition,command.previousId,command.draft)
      case 'assign-package': return this.repository.assignPackage(lab,actor,command)
      case 'simulate':
        requireLaboratoryAdmin(scope)
        return {simulation:true,calculation:calculateBench(command.definition,command.readings,[],true)}
      case 'projection': return this.repository.projection(lab,command.orderId,command.sampleIds)
      case 'assign': return this.repository.assign(lab,actor,command.orderId,[command.sampleId],command.methodId)
      case 'assign-panel': return this.repository.assign(lab,actor,command.orderId,command.sampleIds,command.methodId,command.parameterKeys)
      case 'preview':
      case 'save': return this.repository.batch(lab,actor,command.orderId,command.rows,command.action==='save',calculate)
      case 'submit-batch':
        return this.repository.submitBatch(lab,actor,command.orderId,command.methodId,command.rows,command.note)
      case 'review':
        if (command.decision!=='submit') requireLaboratoryAdmin(scope)
        return this.repository.review(lab,actor,command.orderId,command.assayId,command.revision,command.decision,command.note)
      default:
        requireLaboratoryAdmin(scope)
        if((command.action==='create'||command.action==='configure')&&command.definition.kind==='DIRECT'&&
          command.definition.parameters.some(f=>f.key==='ph'&&/^(?:SME?WW\s*)?4500\s*[-–]?\s*B\b/i.test(f.method?.trim()||'')))
          throw new AppError(422,'BENCH_PROCEDURE_REQUIRED')
        return this.repository.changeMethod(lab,actor,command as MethodChange,(method,readings,expected)=>{
          const calculation=calculate(method,readings,[],true)
          requireComplete(calculation)
          const available=calculation.results.filter(result=>result.display!==null)
          if (!available.length || Object.keys(expected).length!==available.length ||
            available.some(row=>expected[row.key]!==row.display)) throw new AppError(422,'BENCH_KNOWN_CASE')
          return calculation
        }, saved => {
          const d=definitionSchema.parse(saved.definition)
          if(d.kind!=='DIRECT'||!d.reportPanel||d.formulaNote||
            d.parameters.some(f=>f.dualUnit||f.precision!==undefined))
            throw new AppError(422,'BENCH_CALCULATION_REQUIRED')
          if(d.parameters.some(f=>!f.method?.trim() ||
            (f.key==='ph' && /^(?:SME?WW\s*)?4500\s*[-–]?\s*B\b/i.test(f.method))))
            throw new AppError(422,'BENCH_PROCEDURE_REQUIRED')
        })
    }
  }
}
