import { request } from './api'
import type { Device } from './collection-preparation'

export const controlLabels = { calibration: 'Calibração', verification: 'Verificação intermediária', beforeUse: 'Verificação antes do uso', maintenance: 'Manutenção preventiva' }
export const usageLabels = { FIELD: 'Campo', LABORATORY: 'Laboratório', BOTH: 'Ambos' }
export const operationalLabels = { AVAILABLE: 'Disponível', IN_USE: 'Em utilização', MAINTENANCE: 'Em manutenção', UNAVAILABLE: 'Indisponível', INACTIVE: 'Inativo' }
export const metrologicalLabels = { OK: 'Regular', DUE: 'Calibração próxima', EXPIRED: 'Calibração pendente ou vencida', PENDING: 'Verificação pendente', FAILED: 'Reprovado ou em avaliação', NA: 'Não aplicável' }
export type Control = { interval?: number; unit?: 'DAYS' | 'MONTHS'; initialLast?: string; initialNext?: string; warningDays: number; criterion?: string; block: boolean }
export type Profile = {
 category?: string; manufacturer?: string; model?: string; asset?: string; responsible?: string; location?: string
 acquisition?: string; commissioned?: string; usage?: keyof typeof usageLabels; status?: 'AVAILABLE' | 'UNAVAILABLE' | 'MAINTENANCE'
 notes?: string; specs?: Record<string, string>; parameterSpecs?: (Record<string, string> & { parameter: string })[]
 controls?: Partial<Record<keyof typeof controlLabels, Control>>
}
type Allocation = {
 routeId: string; deliveredAt: string; deliveredBy: string; receivedBy: string; returnedAt?: string
 returnedBy?: string; returnCondition?: string
 route: { name?: string; stops: { serviceOrderId?: string; sampleId?: string; sampleCode: string; orderNumber?: string }[] }
}
export type Equipment = Device & {
 profile: Profile | null; parameters: { parameter: string }[]; allocations?: Allocation[]
 state: { operational: keyof typeof operationalLabels; metrological: keyof typeof metrologicalLabels
  calibrationDue?: string; calibrationStatus: 'EXPIRED' | 'DUE' | 'MISSING' | 'OK' | 'NA'; verificationPending: boolean
  maintenanceDue?: string; maintenancePending: boolean; maintenanceUpcoming: boolean; blocking: boolean
  maintenanceEventId?: string; maintenanceOpen?: boolean; maintenanceReleasePending?: boolean; releaseEvidenceReady?: boolean; functionalReleaseAllowed?: boolean }
}
type EquipmentData = { historicalRoutes?: {id:string;name?:string;dispatchedAt:string}[]; fieldMeasurements?: {id:string;routeId:string;location:string;measurement:{parameter:string;measuredAt:string;equipment:{state:{metrological:keyof typeof metrologicalLabels}}}}[]
 used?: { id:string; identification:string; analysisEquipment:{id:string;at:string;parameter?:string;state:{metrological:keyof typeof metrologicalLabels}}[] }[]; devices: Equipment[]; parameters: string[]; categories: string[]; canRelease: boolean; stockEnabled: boolean }
export type EquipmentReference = {
 key: string; name: string; category: string; type: string; usage: keyof typeof usageLabels
 suggestedParameters: string[]; registeredCount: number
}
export type EquipmentImportItem = { catalogKey: string; name: string; code: string; serial?: string; parameters: string[] }
export type EquipmentImportResult = { index: number; status: string; deviceId?: string }
export function equipmentService(lab?: string) {
 const path = '/collection-routes/preparation'
 const query = lab ? '?' + new URLSearchParams({ laboratoryId: lab }) : ''
 const post = (body: object) => ({ method: 'POST', body: JSON.stringify(body) })
 return {
  read: (id?: string) => request<EquipmentData>(path + '/devices' + (id ? '/' + encodeURIComponent(id) : '') + query),
  catalog: () => request<EquipmentReference[]>(path + '/equipment-catalog' + query),
  importCatalog: (items: EquipmentImportItem[]) =>
   request<{ results: EquipmentImportResult[] }>(path + '/equipment-catalog/import' + query, post({ items })),
  category: (name: string) => request(path + '/device-categories' + query, post({ name })),
  returnDevice: (id: string, routeId: string, condition: string, damage: boolean) =>
   request(path + '/devices/' + id + '/returns' + query, post({ routeId, condition, damage })),
 }
}
