import { request } from './api'

export const inventoryUnits = ['un', 'mL', 'L', 'g', 'kg'] as const
export type StockStatus = 'LOW' | 'EMPTY' | 'OK'
export type LotStatus = 'AVAILABLE' | 'EXPIRING' | 'EXPIRED' | 'EMPTY'
export type StockLot = {
 id: string; itemId: string; code: string; balance: string; receivedOn: string
 supplier?: string | null
 expiresOn: string | null; unitCost: string | null; status: LotStatus
}
export type StockItem = {
 id: string; name: string; catalogKey?: string | null; unit: typeof inventoryUnits[number]; minimum: string; usable: string
 status: StockStatus; lots: StockLot[]
}
export type CatalogItem = {
 key: string; name: string; category: string; suggestedUnit: StockItem['unit']; active: boolean
 localItemId: string | null; similarItems: Pick<StockItem, 'id' | 'name' | 'unit' | 'minimum'>[]
}
export type CatalogSelection = Pick<StockItem, 'name' | 'unit' | 'minimum'> & { catalogKey: string }
export type CatalogResult = {
 catalogKey: string; itemId?: string
 status: 'CREATED' | 'ALREADY_IMPORTED' | 'NOT_FOUND' | 'INACTIVE' | 'NAME_CONFLICT' | 'WHOLE_UNITS_REQUIRED'
}
export type Inventory = { today: string; warningDays: number; items: StockItem[] }
export const movementLabels = {
 ENTRY: 'Entrada', CONSUMPTION: 'Consumo', LOSS: 'Perda', ADJUSTMENT: 'Ajuste', REVERSAL: 'Estorno',
}
export type Movement = {
 id: string; kind: keyof typeof movementLabels; quantity: string; unitCost: string | null
 occurredOn: string; actorName: string; reason: string | null
 lot: { code: string; item: Pick<StockItem, 'id' | 'name' | 'unit'> }
 preparation: { id: string; code: string } | null
 deviceEvent?: { kind: string; device: { id: string; code: string } } | null
}
export type ConsumptionLine = { lotId: string; quantity: string }

export function inventoryService(lab?: string) {
 function send<T>(path = '', method = 'GET', data?: unknown, filters?: Record<string, string>) {
  const query = new URLSearchParams(filters)
  if (lab) query.set('laboratoryId', lab)
  return request<T>('/inventory' + path + (query.size ? '?' + query : ''), {
   method, body: data === undefined ? undefined : JSON.stringify(data),
  })
 }
 return {
  availability: () => send<{ enabled: boolean }>('/availability'),
  catalog: () => send<CatalogItem[]>('/catalog'),
  importCatalog: (items: CatalogSelection[]) => send<{ results: CatalogResult[] }>('/catalog/import', 'POST', { items }),
  overview: () => send<Inventory>(),
  movements: (filters: Record<string, string>) => send<{ rows: Movement[]; hasNext: boolean }>('/movements', 'GET', undefined, filters),
  item: (body: object, id?: string) => send('/items' + (id ? '/' + id : ''), id ? 'PUT' : 'POST', body),
  entry: (body: object) => send('/lots', 'POST', body),
  consumeAssay:(body:object)=>send('/assays','POST',body),
  movement: (body: object) => send('/movements', 'POST', body),
  settings: (warningDays: number) => send('/settings', 'PUT', { warningDays }),
  draft: (id: string, body: object) => send('/preparations/' + id, 'PUT', body),
  finalize: (id: string, revision: number) => send('/preparations/' + id + '/finalize', 'POST', { revision }),
  reverse: (id: string, reason: string) => send('/preparations/' + id + '/reverse', 'POST', { reason }),
 }
}

export function decimalInput(value: FormDataEntryValue | null) {
 return String(value ?? '').trim().replace(',', '.')
}

export function stockDate(value?: string | null) {
 return value ? value.slice(0, 10).split('-').reverse().join('/') : '—'
}

export function stockNumber(value: string) {
 return value.replace('.', ',')
}

export function stockCost(value: string) {
 return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 6 }).format(Number(value))
}
