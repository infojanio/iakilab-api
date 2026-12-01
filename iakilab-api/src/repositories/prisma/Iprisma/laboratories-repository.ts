export type LaboratoryInput = { name: string; slug: string; document?: string }

export interface LaboratoriesRepository {
  createLaboratory(data: LaboratoryInput): Promise<unknown>
  laboratories(): Promise<unknown[]>
}
