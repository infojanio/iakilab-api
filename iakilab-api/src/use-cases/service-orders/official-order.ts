import { AppError } from '../../domain.js'
import type { LocalPdfStorage, PdfStorage } from '../../lib/pdf-storage.js'
import { renderOfficialOrder } from '../../lib/render-official-order.js'
import type { OfficialOrderRepository } from '../../repositories/prisma/Iprisma/official-order-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { requireLaboratoryAdmin, type Scope } from '../laboratory/scope.js'

type Command = { action: 'list' } | { action: 'download'; version: number } | { action: 'publish'; previous: number }

export class OfficialOrderUseCase {
  constructor(private auth: AuthService, private repo: OfficialOrderRepository,
    private local: LocalPdfStorage, private downloads: PdfStorage) {}

  execute(scope: Scope, id: string, command: { action: 'list' }): ReturnType<OfficialOrderRepository['versions']>
  execute(scope: Scope, id: string, command: { action: 'download'; version: number }): Promise<Buffer>
  execute(scope: Scope, id: string, command: { action: 'publish'; previous: number }): Promise<{ version: number }>
  async execute(scope: Scope, id: string, command: Command) {
    const lab = await this.auth.tenant(scope.actor, scope.laboratoryId)
    if (command.action === 'download') {
      const file = await this.repo.file(lab, id, command.version)
      if (!file) throw new AppError(404, 'PDF_NOT_FOUND')
      return this.downloads.read(file.storageKey, file.sha256, file.byteLength)
    }
    if (command.action === 'publish') requireLaboratoryAdmin(scope)
    const source = await this.repo.source(lab, id)
    if (!source) throw new AppError(404, 'RECORD_NOT_FOUND')
    if (command.action === 'list') return this.repo.versions(lab, id)
    if (!source.operationalClosedAt) throw new AppError(409, 'OFFICIAL_ORDER_NOT_CLOSED')
    const version = command.previous + 1
    const bytes = await renderOfficialOrder(source, version)
    const { discard, ...file } = await this.local.savePdf(lab, bytes)
    try {
      await this.repo.publish(lab, id, scope.actor.user.id, command.previous, file)
    } catch (error) {
      // Connection loss may leave the commit outcome uncertain.
      if (error instanceof AppError) await discard().catch(() => undefined)
      throw error
    }
    return { version }
  }
}
