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
  if (!['ADMIN','ANALISTA'].includes(scope.actor.role) || (['rules', 'device', 'category', 'equipment-catalog', 'import-equipment'].includes(command.action) && scope.actor.role !== 'ADMIN'))
   throw new AppError(403, 'ROLE_NOT_ALLOWED')
  const lab = await this.auth.tenant(scope.actor, scope.laboratoryId)
  const { id, name } = scope.actor.user
  const actor = { id, name }
  const technicalUsers = process.env.EQUIPMENT_TECHNICAL_USER_IDS?.split(',').map(value => value.trim()).filter(Boolean) ?? []
  const canRelease = scope.actor.role === 'ADMIN' || technicalUsers.includes(id)
  switch (command.action) {
   case 'catalog': return { ...await this.repository.catalog(lab) as object, stockEnabled: await this.auth.stockEnabled(lab, this.stockPilot) }
   case 'equipment-catalog': return this.repository.equipmentCatalog(lab)
   case 'import-equipment': return this.repository.importEquipment(lab, command.items, actor)
   case 'equipment': return { ...await this.repository.equipment?.(lab, command.id) as object, stockEnabled: await this.auth.stockEnabled(lab, this.stockPilot),
    canRelease }
   case 'category': return this.repository.saveCategory?.(lab, command.name)
   case 'return-device': return this.repository.returnDevice?.(lab, command.id, command.routeId, command.condition, command.damage, actor)
   case 'device': return this.repository.saveDevice(lab, command.id, command.data, actor)
   case 'lot':
    if (await this.auth.stockEnabled(lab, this.stockPilot)) throw new AppError(409, 'STOCK_PREPARATION_REQUIRED')
    return this.repository.saveLot(lab, command.id, command.data, actor)
   case 'rules': return this.repository.saveRules(lab, command.data)
   case 'preview': case 'prepare': return this.repository.evaluate(lab, command.id, command.data, command.action === 'prepare')
   case 'evidence': return this.download(lab, command.id)
   case 'event': {
    if (command.data.kind === 'DOCUMENT' && !command.attachment) throw new AppError(422, 'PDF_REQUIRED')
    if (command.data.kind === 'RELEASE' && !canRelease)
     throw new AppError(403, 'ROLE_NOT_ALLOWED')
    if (command.data.stock?.length && !(await this.auth.stockEnabled(lab, this.stockPilot))) throw new AppError(404, 'STOCK_LOT_NOT_FOUND')
    const file = command.attachment ? await this.storage.savePdf(lab, command.attachment) : undefined
    try {
     const evidence = file && { storageKey: file.storageKey, byteLength: file.byteLength, sha256: file.sha256 }
     const result = await this.repository.addEvent(lab, command.id, command.data, actor, evidence)
     if (result && typeof result === 'object' && 'replayed' in result) await file?.discard().catch(() => undefined)
     return result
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
