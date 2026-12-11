import { request, requestReportPreview } from './api'

export type Material = { name: string; lot: string; quantity?: string; unit?: string }
export type Reading = { name: string; value: string; unit?: string; criterion?: string }
export type EventKind = 'CALIBRATION' | 'ADJUSTMENT' | 'VERIFICATION' | 'MAINTENANCE' | 'DOCUMENT' | 'RELEASE' | 'AUDIT'
export type DeviceEvent = {
 id: string; kind: EventKind; occurredAt: string; recordedAt: string; hasEvidence: boolean; supersedesId?: string
 record: {
  responsible: string; procedure: string; notes?: string; standards: Material[]; correctionReason?: string
  certificate?: string; nextAt?: string; adjustment?: string; result?: 'APPROVED' | 'FAILED'; adjustmentId?: string
  readings?: (Reading & { reference?: string })[]; stock?: Material[]
  calibrationType?: string; provider?: string; uncertainty?: string; criterion?: string; outcome?: string; conformity?: string
  reason?: string; before?: string; after?: string; followUp?: string; functionalCheck?: true
  maintenanceType?: string; completedAt?: string; parts?: string; cost?: string; documentType?: string
  author: { name: string }
 }
}
export type Device = { id: string; code: string; name: string; type: string; serial?: string; active: boolean; events: DeviceEvent[]; parameters?: { parameter: string }[]; state?: { blocking: boolean; operational?: string; calibrationStatus?: string; verificationPending?: boolean; maintenancePending?: boolean; metrological?: string }; profile?: {usage?: string} | null }
export type PrepLot = {
 id: string; code: string; bottleType: string; quantity: number; used: number; preparedAt: string; expiresAt?: string; available: boolean
 stage?: 'LEGACY' | 'DRAFT' | 'FINALIZED' | 'REVERSED'; revision?: number
 record: {
  responsible: string; inputs: (Material & { lotId?: string; cost?: string | null })[]; condition?: string
  cost?: { known: string; total: string | null; perBottle: string | null }
  reversal?: { reason: string; at: string; actor: { name: string } }
 }
}
export const conditions = {
 DEVICE_INACTIVE: 'Equipamento inativo',
 CALIBRATION_MISSING: 'Calibração ausente',
 CALIBRATION_EXPIRED: 'Calibração vencida',
 VERIFICATION_MISSING: 'Verificação ausente',
 VERIFICATION_EXPIRED: 'Verificação vencida',
 VERIFICATION_FAILED: 'Verificação reprovada',
 POST_ADJUSTMENT: 'Ajuste sem verificação posterior aprovada',
 LOT_MISSING: 'Frasco sem lote de preparo',
 LOT_EXPIRED: 'Lote vencido',
 LOT_UNAVAILABLE: 'Lote indisponível ou sem saldo',
} as const
export type Rule = { condition: keyof typeof conditions; action: 'WARN' | 'BLOCK'; deviceType?: string | null; collectionType?: string | null; intervalHours?: number | null }
export type Assignment = { stopId: string; sampleId: string; number: number; lotId: string }
export type Preparation = { deviceIds: string[]; assignments: Assignment[] }
export type Issue = { condition: string; subject: string; reason: string; action: 'INFO' | 'WARN' | 'BLOCK' }
export type Evaluation = {
 evaluatedAt: string
 expectedParameters?: string[]
 devices: (Omit<Device,'events'> & {
  calibration?: DeviceEvent; verification?: DeviceEvent; adjustment?: DeviceEvent; postAdjustmentVerification?: DeviceEvent; conditions: Issue[]
 })[]
 lots: (PrepLot & { assigned: number })[]
 bottles: (Omit<Assignment,'lotId'> & { lotId: string | null; sample: string; conditions: Issue[] })[]
 issues: Issue[]
 rules: Rule[]
}
type Catalog = { devices: Device[]; lots: PrepLot[]; rules: Rule[]; stockEnabled?: boolean }
const scope = (lab?: string) => lab ? '?' + new URLSearchParams({ laboratoryId: lab }) : ''
const path = '/collection-routes/preparation'
function send<T>(url: string, lab?: string, method = 'GET', data?: unknown) {
 return request<T>(url + scope(lab), { method, body: data === undefined ? undefined : JSON.stringify(data) })
}
export const preparationService = {
 catalog: (lab?: string) => send<Catalog>(path, lab),
 saveDevice: (data: object, lab?: string, id?: string) => send(path + '/devices' + (id ? '/' + id : ''), lab, id ? 'PUT' : 'POST', data),
 event: (id: string, data: object, lab?: string, file?: File) => {
  const url = path + '/devices/' + id + '/events'
  if (!file) return send(url, lab, 'POST', data)
  const body = new FormData()
  body.append('event', JSON.stringify(data))
  body.append('file', file)
  return request(url + scope(lab), { method: 'POST', body })
 },
 evidence: (id: string, lab?: string) => requestReportPreview(path + '/events/' + id + '/evidence' + scope(lab)),
 saveLot: (data: object, lab?: string, id?: string) => send(path + '/lots' + (id ? '/' + id : ''), lab, id ? 'PUT' : 'POST', data),
 saveRules: (data: Rule[], lab?: string) => send(path + '/rules', lab, 'PUT', data),
 preview: (id: string, data: Preparation, lab?: string) => send<Evaluation>('/collection-routes/' + id + '/preparation/preview', lab, 'POST', data),
 save: (id: string, data: Preparation, lab?: string) => send<Evaluation>('/collection-routes/' + id + '/preparation', lab, 'PUT', data),
}
export const bottleAssignmentKey = ({ stopId, sampleId, number }: Omit<Assignment,'lotId'>) => `${stopId}/${sampleId}/${number}`
