import type { PdfStorage } from '../../lib/pdf-storage.js'
import type { ReportIssuanceRepository } from '../../repositories/prisma/Iprisma/report-issuance-repository.js'

import { readPublishedPdf } from './read-published-pdf.js'

export class DownloadPublicReportUseCase {
  constructor(
    private repository: Pick<ReportIssuanceRepository, 'findPublished'>,
    private storage: PdfStorage,
  ) {}

  async execute(code: string) {
    return readPublishedPdf(this.storage, await this.repository.findPublished(code))
  }
}
