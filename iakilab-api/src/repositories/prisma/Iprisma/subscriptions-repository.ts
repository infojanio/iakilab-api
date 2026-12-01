export type SubscriptionInput = {
  laboratoryId: string
  planId: string
  startsAt: Date
  expiresAt: Date
}

export interface SubscriptionsRepository {
  createSubscription(data: SubscriptionInput): Promise<unknown>
  subscriptions(): Promise<unknown[]>
}
