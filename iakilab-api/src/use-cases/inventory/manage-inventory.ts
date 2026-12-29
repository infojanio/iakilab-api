import { AppError } from '../../domain.js'
import type { InventoryCommand, InventoryRepository } from '../../repositories/prisma/Iprisma/inventory-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import type { Scope } from '../laboratory/scope.js'

export class ManageInventoryUseCase {
 constructor(private auth: AuthService, private repository: InventoryRepository, private pilot?: string) {}

 async execute(scope: Scope, command: InventoryCommand | { action: 'availability' }) {
  const lab = await this.auth.tenant(scope.actor, scope.laboratoryId)
  if (!['ADMIN', 'ANALISTA'].includes(scope.actor.role)) throw new AppError(403, 'ROLE_NOT_ALLOWED')
  const enabled = await this.auth.stockEnabled(lab, this.pilot)
  if (command.action === 'availability') return { enabled }
  if (!enabled) throw new AppError(404, 'RECORD_NOT_FOUND')
  if (['settings', 'assay', 'movement', 'reverse'].includes(command.action) && scope.actor.role !== 'ADMIN')
   throw new AppError(403, 'ROLE_NOT_ALLOWED')
  const { id, name } = scope.actor.user
  return this.repository.execute(lab, { id, name }, command)
 }
}
