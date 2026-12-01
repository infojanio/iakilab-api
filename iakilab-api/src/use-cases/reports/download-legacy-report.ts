import type { PdfStorage } from '../../lib/pdf-storage.js'
import type { ReportIssuanceRepository } from '../../repositories/prisma/Iprisma/report-issuance-repository.js'

import { readPublishedPdf } from './read-published-pdf.js'

export class DownloadLegacyReportUseCase {
  constructor(
    private repository: Pick<ReportIssuanceRepository, 'findPublishedByFilename' | 'findPublished'>,
    private storage: PdfStorage,
  ) {}

  async execute(filename: string) {
    const report = await this.repository.findPublishedByFilename(filename)
    if (report) return readPublishedPdf(this.storage, report)
    const alias =
      /^laudo-([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.pdf$/i.exec(filename)
    return readPublishedPdf(
      this.storage,
      alias ? await this.repository.findPublished(alias[1]) : null,
    )
  }
}
