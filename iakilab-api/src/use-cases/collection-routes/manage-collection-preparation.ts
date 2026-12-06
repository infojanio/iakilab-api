import { AppError } from '../../domain.js'
import type { LocalPdfStorage } from '../../lib/pdf-storage.js'
import type { CollectionPreparationRepository, PreparationCommand } from '../../repositories/prisma/Iprisma/collection-preparation-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import type { Scope } from '../laboratory/scope.js'

export class ManageCollectionPreparationUseCase {
 constructor(private auth: AuthService, private repository: CollectionPreparationRepository, private storage: LocalPdfStorage, private stockPilot?: string) {}

 execute(scope: Scope, command: Extract<PreparationCommand, { action: 'evidence' }>): Promise<Buffer>
 execute(scope: Scope, command: PreparationCommand): Promise<unknown>
 async execute(scope: Scope, command: PreparationCommand) {
  if (!['ADMIN','ANALISTA'].includes(scope.actor.role) || (command.action === 'rules' && scope.actor.role !== 'ADMIN'))
   throw new AppError(403, 'ROLE_NOT_ALLOWED')
  const lab = await this.auth.tenant(scope.actor, scope.laboratoryId)
  const { id, name } = scope.actor.user
  const actor = { id, name }
  switch (command.action) {
   case 'catalog': return { ...await this.repository.catalog(lab) as object, stockEnabled: lab === this.stockPilot }
   case 'device': return this.repository.saveDevice(lab, command.id, command.data)
   case 'lot':
    if (lab === this.stockPilot) throw new AppError(409, 'STOCK_PREPARATION_REQUIRED')
    return this.repository.saveLot(lab, command.id, command.data, actor)
   case 'rules': return this.repository.saveRules(lab, command.data)
   case 'preview': case 'prepare': return this.repository.evaluate(lab, command.id, command.data, command.action === 'prepare')
   case 'evidence': return this.download(lab, command.id)
   case 'event': {
    const file = command.attachment ? await this.storage.savePdf(lab, command.attachment) : undefined
    try {
     const evidence = file && { storageKey: file.storageKey, byteLength: file.byteLength, sha256: file.sha256 }
     return await this.repository.addEvent(lab, command.id, command.data, actor, evidence)
    } catch (error) {
     await file?.discard().catch(() => undefined)
     throw error
    }
   }
  }
 }

 private async download(lab: string, id: string): Promise<Buffer> {
  const file = await this.repository.evidence(lab, id)
  if (!file || !file.storageKey.startsWith(lab + '/')) throw new AppError(404, 'PDF_NOT_FOUND')
  return this.storage.read(file.storageKey, file.sha256, file.byteLength)
 }
}
