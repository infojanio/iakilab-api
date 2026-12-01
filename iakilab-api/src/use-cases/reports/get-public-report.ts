import { AppError } from '../../domain.js'
import type { PdfStorage } from '../../lib/pdf-storage.js'
import type { ReportIssuanceRepository } from '../../repositories/prisma/Iprisma/report-issuance-repository.js'
import { verifiedFile } from './report-dto.js'

import { readPublishedPdf } from './read-published-pdf.js'

export class GetPublicReportUseCase {
  constructor(
    private repository: Pick<ReportIssuanceRepository, 'findPublished' | 'series'>,
    private storage: PdfStorage,
  ) {}

  async execute(code: string) {
    const report = await this.repository.findPublished(code)
    if (!report) throw new AppError(404, 'PUBLISHED_REPORT_NOT_FOUND')
    const bytes = await readPublishedPdf(this.storage, report)
    const series = await this.repository.series(
      report.laboratoryId,
      report.rectificationRootId ?? report.id,
      true,
    )
    const current = [...series].reverse().find((row) => row.publicCode && verifiedFile(row))
    const superseded = current && current.id !== report.id && current.publicCode
    return {
      bytes,
      metadata: {
        identification: report.identification,
        signatureStatus: 'VERIFIED',
        documentStatus: superseded ? 'SUPERSEDED' : 'CURRENT',
        ...(superseded && { currentCode: superseded }),
        createdAt: report.createdAt.toISOString(),
        issuedAt: report.versions[0].issuedAt?.toISOString(),
        downloadPath: '/public/reports/' + encodeURIComponent(code) + '/pdf',
      },
    }
  }
}
