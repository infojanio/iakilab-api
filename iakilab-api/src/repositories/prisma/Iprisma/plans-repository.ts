export type PlanInput = {
  name: string
  price: string
  users: number
  reports: number
  storageGB: number
  active: boolean
}

export interface PlansRepository {
  savePlan(data: PlanInput, id?: string): Promise<unknown>
  plans(): Promise<unknown[]>
}
