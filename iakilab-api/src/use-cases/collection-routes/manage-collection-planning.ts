import { AppError } from '../../domain.js'
import type { AuthService } from '../auth/auth-service.js'
import type { Scope } from '../laboratory/scope.js'
import type { CollectionPlanningRepository, FieldExecution, FieldExecutionEntry, FieldPlan, RecurringPlan } from '../../repositories/prisma/Iprisma/collection-planning-repository.js'

type Command = { action:'collectors'|'plans'|'options' }
 | {action:'savePlan'; input:RecurringPlan; id?:string}
 | {action:'generate'; id:string; month:string}
 | {action:'createField'; input:FieldPlan & {orderId?:string}}
 | {action:'batch'; id:string; entries:FieldExecutionEntry[]}
 | {action:'executeField'; id:string; stopId:string; input:FieldExecution}
 | {action:'link'; id:string; orderId:string; sampleIds:string[]}
 | {action:'complete'; id:string}

export class ManageCollectionPlanningUseCase {
 constructor(private auth:AuthService,private repo:CollectionPlanningRepository) {}
 async execute(scope:Scope,command:Command){
  if (scope.actor.role === 'SUPER_ADMIN') throw new AppError(403, 'ROLE_NOT_ALLOWED')
  const lab=await this.auth.tenant(scope.actor,scope.laboratoryId)
  switch(command.action){
   case 'options':return this.repo.options(lab)
   case 'batch':return this.repo.executeFieldBatch(lab,command.id,command.entries,{id:scope.actor.user.id,name:scope.actor.user.name})
   case 'collectors':return this.repo.collectors(lab)
   case 'plans':return this.repo.plans(lab)
   case 'savePlan':return this.repo.savePlan(lab,command.input,command.id)
   case 'generate':return this.repo.generate(lab,command.id,command.month)
   case 'createField':return this.repo.createField(lab,command.input)
   case 'executeField':return this.repo.executeField(lab,command.id,command.stopId,command.input,{id:scope.actor.user.id,name:scope.actor.user.name})
   case 'link':return this.repo.link(lab,command.id,command.orderId,command.sampleIds)
   case 'complete':return this.repo.complete(lab,command.id)
  }
 }
}
