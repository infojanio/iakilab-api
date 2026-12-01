export type LaboratoryUserInput = {
  name: string
  email: string
  role: 'ADMIN' | 'ANALISTA'
  laboratoryId: string
}

export interface UsersRepository {
  createLaboratoryUser(
    data: LaboratoryUserInput & { passwordHash: string },
  ): Promise<LaboratoryUserInput & { id: string }>
  updateLaboratoryUser(
    id: string,
    data: LaboratoryUserInput & { passwordHash?: string },
  ): Promise<LaboratoryUserInput & { id: string }>
  deleteLaboratoryUser(id: string, laboratoryId: string): Promise<void>
}
