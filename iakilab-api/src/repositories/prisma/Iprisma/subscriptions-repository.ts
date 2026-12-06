export type SubscriptionInput = {
  laboratoryId: string
  planId: string
  startsAt: Date
  expiresAt: Date
}

export type SubscriptionChange =
  | { action: 'renew'; startsAt?: Date; expiresAt: Date }
  | { action: 'switch'; planId: string; expiresAt: Date }
  | { action: 'adjustExpiry'; expiresAt: Date }
  | { action: 'cancel' }
  | { action: 'reactivate' }

export interface SubscriptionsRepository {
  changeSubscription(actorId: string, laboratoryId: string, id: string, change: SubscriptionChange): Promise<unknown>
  createSubscription(data: SubscriptionInput, actorId: string): Promise<unknown>
  subscriptions(): Promise<unknown[]>
}
