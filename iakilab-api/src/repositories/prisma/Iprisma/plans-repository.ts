export type PlanInput = {
  name: string
  price: string
  durationDays?: number
  users: number | null
  reports: number | null
  storageGB?: number
  storageBytes?: string | null
  active: boolean
}

export interface PlansRepository {
  savePlan(data: PlanInput, id?: string): Promise<unknown>
  plans(): Promise<unknown[]>
  plan(id: string): Promise<unknown>
}
