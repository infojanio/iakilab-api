type Period = {
  status: string
  startsAt: Date
  expiresAt: Date
  cancelAtPeriodEnd: boolean
}

export function subscriptionSituation(period: Period, now: Date, usage?: { activeUsers: number; maxUsers: number | null }): string {
  if (period.status !== 'ACTIVE') return period.status
  if (period.expiresAt <= now) return period.cancelAtPeriodEnd ? 'CANCELED' : 'EXPIRED'
  if (period.startsAt > now) return 'SCHEDULED'
  return usage?.maxUsers != null && usage.activeUsers > usage.maxUsers ? 'LIMIT_EXCEEDED' : 'CURRENT'
}
