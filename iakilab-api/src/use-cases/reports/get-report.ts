import { AppError } from '../../domain.js'
import type { ReportsRepository } from '../../repositories/prisma/Iprisma/reports-repository.js'

import type { PrismaDocumentArchive } from '../../repositories/prisma/prisma-document-archive.js'
import { reportDTO, verifiedFile } from './report-dto.js'

export class GetReportUseCase {
  constructor(private repo: Pick<ReportsRepository, 'find'>, private archive?: Pick<PrismaDocumentArchive, 'status'>) {}

  async execute(lab: string, id: string) {
    const r = await this.repo.find(lab, id)
    if (!r) throw new AppError(404, 'REPORT_NOT_FOUND')
    const file = verifiedFile(r)
    const archive = file && this.archive ? await this.archive.status(lab, file.storageKey) : undefined
    return { ...reportDTO(r), ...(archive && { archive }) }
  }
}
