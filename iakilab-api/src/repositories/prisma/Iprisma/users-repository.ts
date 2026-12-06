export type LaboratoryUserInput = {
  name: string
  email: string
  role: 'ADMIN' | 'ANALISTA'
  laboratoryId: string
}

export type MembershipInput = Pick<LaboratoryUserInput, 'email' | 'role'> & { active: boolean }

export interface UsersRepository {
  firstAccessAccount(laboratoryId: string, userId: string): Promise<{ email: string }>
  recordFirstAccess(userId: string, state: 'SENT' | 'FAILED'): Promise<void>
  saveMembership(laboratoryId: string, input: MembershipInput): Promise<unknown>
  createLaboratoryUser(
    data: LaboratoryUserInput & { passwordHash: string; firstAccess?: boolean },
  ): Promise<LaboratoryUserInput & { id: string }>
  updateLaboratoryUser(
    id: string,
    data: LaboratoryUserInput & { passwordHash?: string },
  ): Promise<LaboratoryUserInput & { id: string }>
  deleteLaboratoryUser(id: string, laboratoryId: string): Promise<void>
}
