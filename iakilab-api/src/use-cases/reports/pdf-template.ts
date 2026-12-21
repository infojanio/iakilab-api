import type { Prisma } from '@prisma/client'
import type { PdfTemplateKey, PdfTemplateRepository } from '../../repositories/prisma/Iprisma/report-drafts-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import type { Scope } from '../laboratory/scope.js'

type Operation = { action: 'read' | 'remove' } | { action: 'save'; fields: Prisma.InputJsonObject }

export class PdfTemplateUseCase {
  constructor(private auth: Pick<AuthService, 'tenant'>, private repository: PdfTemplateRepository) {}

  async execute(scope: Scope, kind: PdfTemplateKey['kind'], operation: Operation) {
    const laboratoryId = await this.auth.tenant(scope.actor, scope.laboratoryId)
    const key = { laboratoryId, userId: scope.actor.user.id, kind }
    switch (operation.action) {
      case 'read': return { template: await this.repository.getPdfTemplate(key) }
      case 'remove': return this.repository.removePdfTemplate(key)
      case 'save': return this.repository.savePdfTemplate(key, operation.fields)
    }
  }
}
