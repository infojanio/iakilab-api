import type { AuthService } from '../auth/auth-service.js'
import type {
  DraftData,
  ReportDraftsRepository,
} from '../../repositories/prisma/Iprisma/report-drafts-repository.js'
import { type Scope } from '../laboratory/scope.js'
import type { LocalPdfStorage } from '../../lib/pdf-storage.js'

import { checkUnsignedPdf } from './check-unsigned-pdf.js'

export class ImportReportPdfUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<ReportDraftsRepository, 'createDraft'>,
    private storage: LocalPdfStorage,
  ) {}

  async execute(
    scope: Scope,
    data: Pick<DraftData, 'identification' | 'customerName'> & { notes: string },
    bytes: Buffer,
  ) {
    const laboratoryId = await this.auth.tenant(scope.actor, scope.laboratoryId)
    await checkUnsignedPdf(bytes)
    const { discard, ...file } = await this.storage.saveOriginal(laboratoryId, bytes)
    try {
      return await this.repository.createDraft(
        laboratoryId,
        scope.actor.user.id,
        {
          identification: data.identification,
          customerName: data.customerName,
          kind: 'PDF_UPLOAD',
          draftData: data,
        },
        file,
      )
    } catch (error) {
      await discard().catch(() => undefined)
      throw error
    }
  }
}
