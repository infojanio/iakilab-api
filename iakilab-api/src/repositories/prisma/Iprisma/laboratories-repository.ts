export type LaboratoryInput = {
  name: string
  slug: string
  document?: string
  active?: boolean
  phone?: string | null
  city?: string | null
  postalCode?: string | null
  street?: string | null
  latitude?: number | null
  longitude?: number | null
  avatarUrl?: string | null
  bannerUrl?: string | null
}

export type InitialLaboratorySetup = {
  admin?: { name: string; email: string; passwordHash: string }
  subscription?: { planId: string; startsAt: Date; expiresAt: Date }
}

export type LaboratoryUpdate = Omit<LaboratoryInput, 'document'> & {
  document: string | null
  active: boolean
  stockEnabled?: boolean
}

export interface LaboratoriesRepository {
  getDetail(id: string): Promise<unknown>
  updateRegistration(id: string, data: LaboratoryUpdate): Promise<unknown>
  createLaboratory(data: LaboratoryInput, actorId: string, setup?: InitialLaboratorySetup): Promise<{
    id: string
    initialAdminId?: string
  }>
  laboratories(): Promise<unknown[]>
}
