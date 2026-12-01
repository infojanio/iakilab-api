import { AppError } from '../../domain.js'
import type { BoxReceiptInput, FieldProfileInput } from '../../lib/field-record-input.js'
import type { Correction, CorrectionKind, FieldOperationsRepository, RecollectionPlan } from '../../repositories/prisma/Iprisma/field-operations-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import type { Scope } from '../laboratory/scope.js'

type Command = {action:'profiles'} | {action:'profile';data:FieldProfileInput} |
 {action:'corrections';id:string;kind:CorrectionKind} | {action:'correction';id:string;kind:CorrectionKind;data:Correction} |
 {action:'box';id:string;data:BoxReceiptInput} | {action:'recollect';id:string;plan:RecollectionPlan}

export class ManageFieldOperationsUseCase {
 constructor(private auth:AuthService,private repo:FieldOperationsRepository){}
 async execute(scope:Scope,command:Command){
  if(scope.actor.role==='SUPER_ADMIN')throw new AppError(403,'ROLE_NOT_ALLOWED')
  const actor={id:scope.actor.user.id,name:scope.actor.user.name}
  const lab=await this.auth.tenant(scope.actor,scope.laboratoryId)
  switch(command.action){
   case 'corrections':return this.repo.corrections(lab,command.kind,command.id)
   case 'correction':return this.repo.addCorrection(lab,command.kind,command.id,command.data,actor)
   case 'profiles':return this.repo.profiles(lab)
   case 'profile':
    if(scope.actor.role!=='ADMIN')throw new AppError(403,'ROLE_NOT_ALLOWED')
    return this.repo.saveProfile(lab,command.data)
   case 'box':return this.repo.receiveBox(lab,command.id,command.data,actor)
   case 'recollect':return this.repo.recollect(lab,command.id,command.plan,actor)
  }
 }
}
