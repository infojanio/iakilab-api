import type { Report, ReportStage, ReportKind, Prisma } from '@prisma/client'

export type DraftData = Pick<Report, 'identification' | 'customerName'> & {
  kind: ReportKind
  draftData: Prisma.InputJsonObject
}

export type OriginalPdf = { storageKey: string; sha256: string; byteLength: number }

export type DraftTransition = {
  from: ReportStage
  to: ReportStage
  revision: number
  actorId: string
  action: 'EDITED' | 'SUBMITTED' | 'VALIDATED' | 'RETURNED' | 'RECTIFICATION_PDF_REPLACED'
  reason?: string
  draft?: DraftData
  original?: OriginalPdf
}

export type PdfTemplateKey = {
  laboratoryId: string
  userId: string
  kind: 'WATER' | 'SOIL'
}

export interface PdfTemplateRepository {
  getPdfTemplate(key: PdfTemplateKey): Promise<Prisma.JsonValue | null>
  savePdfTemplate(key: PdfTemplateKey, fields: Prisma.InputJsonObject): Promise<void>
  removePdfTemplate(key: PdfTemplateKey): Promise<void>
}

export interface ReportDraftsRepository {
  createDraft(
    lab: string,
    actorId: string,
    data: DraftData,
    original?: OriginalPdf,
  ): Promise<Report>
  transition(lab: string, id: string, change: DraftTransition): Promise<Report | null>
}
