import QRCode from 'qrcode'
import type { AuthService } from '../auth/auth-service.js'
import type { SamplesRepository } from '../../repositories/prisma/Iprisma/samples-repository.js'
import type { BottleLabel, BottleReference } from '../../repositories/prisma/bottle-label-data.js'
import { requireRecord, type Scope } from '../laboratory/scope.js'

async function withQr(label:BottleLabel) {
  return {...label,qr:await QRCode.toDataURL(label.code,{width:180,margin:4,errorCorrectionLevel:'M'})}
}

export class PrintLabelsUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<SamplesRepository, 'sampleLabels'|'detailedSampleLabels'|'bottleLabels'|'bottleByCode'|'updateBottleLabel'>,
  ) {}

  async execute(scope:Scope,ids:string[],detailed=false) {
    const lab=await this.auth.tenant(scope.actor,scope.laboratoryId)
    if(detailed&&this.repository.detailedSampleLabels) {
      const labels=await this.repository.detailedSampleLabels(lab,ids)
      const byId=new Map(labels.map(label=>[label.id,label]))
      const selected=ids.map(id=>requireRecord(byId.get(id)??null))
      return Promise.all(selected.map(async label=>({...label,containers:await Promise.all(label.containers.map(withQr))})))
    }
    const labels=await this.repository.sampleLabels(lab,ids)
    const byId=new Map(labels.map(label=>[label.id,label]))
    return ids.map(id=>requireRecord(byId.get(id)??null))
  }

  async bottles(scope:Scope,refs:BottleReference[]) {
    const lab=await this.auth.tenant(scope.actor,scope.laboratoryId)
    const labels=await this.repository.bottleLabels?.(lab,refs)??[]
    const byId=new Map(labels.map(label=>[label.id,label]))
    return Promise.all(refs.map(({stopId,sampleId,number})=>withQr(requireRecord(byId.get(stopId+':'+sampleId+':'+number)??null))))
  }

  async bottle(scope:Scope,number:number,metadata?:{purpose:string|null;preservation:string|null}) {
    const lab=await this.auth.tenant(scope.actor,scope.laboratoryId)
    const label=metadata?await this.repository.updateBottleLabel?.(lab,number,metadata):await this.repository.bottleByCode?.(lab,number)
    return withQr(requireRecord(label??null))
  }
}
