export type ExportVersion = {
  number: number
  issuedAt: Date | null
  signedSha256: string | null
  report: { identification: string; rectificationNumber: number }
  files: { storageKey: string; sha256: string; byteLength: number }[]
}

export interface ReportExportRepository {
  issuedVersions(laboratoryId: string, from?: Date): Promise<{ versions: ExportVersion[] } | null>
}
