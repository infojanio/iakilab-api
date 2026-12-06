export const laboratoryProfileFields = [
  { key: 'phone', label: 'Telefone', type: 'tel', maxLength: 32 },
  { key: 'city', label: 'Cidade', maxLength: 120 },
  { key: 'postalCode', label: 'CEP', maxLength: 16 },
  { key: 'street', label: 'Endereço', maxLength: 240 },
  { key: 'latitude', label: 'Latitude', type: 'number', min: -90, max: 90 },
  { key: 'longitude', label: 'Longitude', type: 'number', min: -180, max: 180 },

] as const

export type LaboratoryProfile = Partial<Record<(typeof laboratoryProfileFields)[number]['key'], string | number | null>> & { avatarUrl?: string | null; bannerUrl?: string | null }

export function laboratoryProfilePayload(form: FormData) {
  const fields = Object.fromEntries(laboratoryProfileFields.map(({ key }) => {
    const value = String(form.get(key) ?? '').trim()
    return [key, !value ? null : key === 'latitude' || key === 'longitude' ? Number(value) : value]
  }))
  return { ...fields, avatarUrl: form.get('avatarUrl') || null, bannerUrl: form.get('bannerUrl') || null }
}

export function periodEnd(start: string, durationDays: number) {
  const date = new Date(start)
  if (!Number.isFinite(date.getTime())) return ''
  date.setUTCDate(date.getUTCDate() + durationDays)
  return date.toISOString().slice(0, 10)
}

export const subscriptionLabels: Record<string, string> = {
  CURRENT: 'Vigente', ACTIVE: 'Vigente', CANCEL_PENDING: 'Cancelamento programado',
  CANCELLATION_SCHEDULED: 'Cancelamento programado', EXPIRED: 'Vencida', SCHEDULED: 'Futura',
  CANCELED: 'Cancelada', UNCONFIGURED: 'Sem assinatura',
  LIMIT_EXCEEDED: 'Aguardando regularização', TRIALING: 'Período grátis',
}
