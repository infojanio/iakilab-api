import type { Arrival } from './field-operations'
import {API_URL,request,notAvailable} from './api'
import type {ClientDTO,SampleDTO,InspectionDecision,LaboratoryDTO,PlanDTO,SubscriptionDTO} from '../types/report'
function futureResource<T>(path:string){return {list:(laboratoryId?:string)=>request<T[]>(`${path}${laboratoryId?'?laboratoryId='+encodeURIComponent(laboratoryId):''}`),byId:(id:string,laboratoryId?:string)=>request<T>(`${path}/${encodeURIComponent(id)}${laboratoryId?'?laboratoryId='+encodeURIComponent(laboratoryId):''}`),create:async(_data:Partial<T>)=>notAvailable(),update:async(_id:string,_data:Partial<T>)=>notAvailable()}}
export const clientsService=futureResource<ClientDTO>('/clients')
export type LabelDetails = { laboratory?:string; type?:string; collectedAt?:string|null; collector?:string|null;
 pointCode?:string|null; location?:string|null; locality?:string|null; property?:string|null; plot?:string|null; depth?:string|null }
export type BottleReference={stopId:string;sampleId:string;number:number}
export type BottleLabel = LabelDetails & {id:string;sampleId:string;routeId:string;collected:boolean;
 identification:string;origin:string;serviceOrderNumber?:string;bottleNumber:number;code:string;qr:string;
 purpose:string|null;preservation:string|null}
export type SampleLabel = Pick<SampleDTO, 'id' | 'identification' | 'origin'> & {
 serviceOrderNumber?:string;details?:LabelDetails;bottles?:{number:number;location:string}[];containers?:BottleLabel[] }
export type SampleFields = Pick<SampleDTO, 'identification' | 'type' | 'collectedAt' | 'analyses'
 | 'collectionPoint' | 'property' | 'plot' | 'depth'> & { origin?: string }

export const samplesService = {
 ...futureResource<SampleDTO>('/samples'),
 create(data: SampleFields, laboratoryId?: string, serviceOrderId?: string) {
  const { origin, ...fields } = data
  const payload = serviceOrderId ? { ...fields, serviceOrderId }
   : { ...fields, origin, status: 'Aguardando recebimento' }
  return request<SampleDTO>(samplePath(laboratoryId), { method: 'POST', body: JSON.stringify(payload) })
 },
 update(id: string, data: SampleFields, laboratoryId?: string) {
  return request<SampleDTO>(samplePath(laboratoryId, '/' + encodeURIComponent(id)), {
   method: 'PATCH', body: JSON.stringify(data),
  })
 },
 inspect(id: string, laboratoryId: string | undefined, inspection: {decision:InspectionDecision; condition:string; reason:string; arrival?:Arrival}) {
  return sampleWorkflow(id, laboratoryId, '/inspection', inspection)
 },
 startAnalysis(id: string, laboratoryId?: string) {
  return sampleWorkflow(id, laboratoryId, '/analysis/start')
 },
 saveAnalysis(id: string, laboratoryId: string | undefined, result: string, equipment?: { deviceId: string; parameter?: string }[]) {
  return sampleWorkflow(id, laboratoryId, '/analysis/result', {result,equipment})
 },
 correctAnalysis(id:string, laboratoryId:string|undefined, data:{result:string;previous:string;reason:string}) {
  return request<SampleDTO>(samplePath(laboratoryId, '/'+encodeURIComponent(id)+'/analysis/result'), {
   method:'PATCH',body:JSON.stringify(data),
  })
 },
 labels(ids: string[], laboratoryId?: string) {
  const query = laboratoryId ? '?' + new URLSearchParams({ laboratoryId }) : ''
  return request<SampleLabel[]>('/samples/labels' + query, {
   method: 'POST', body: JSON.stringify({ ids, detailed:true }),
  })
 },
 bottleLabels(bottles:BottleReference[],laboratoryId?:string) {
  return request<BottleLabel[]>(samplePath(laboratoryId,'/labels'),{method:'POST',body:JSON.stringify({bottles})})
 },
 bottle(code:string,laboratoryId?:string) {
  return request<BottleLabel>(samplePath(laboratoryId,'/bottles/'+encodeURIComponent(code)))
 },
 updateBottleLabel(code:string,metadata:{purpose:string|null;preservation:string|null},laboratoryId?:string) {
  return request<BottleLabel>(samplePath(laboratoryId,'/bottles/'+encodeURIComponent(code)),{method:'PATCH',body:JSON.stringify(metadata)})
 },
}
function samplePath(laboratoryId?: string, path = '') {
 const query = laboratoryId ? '?' + new URLSearchParams({ laboratoryId }) : ''
 return '/samples' + path + query
}

function sampleWorkflow(id: string, laboratoryId: string | undefined, action: string, payload?: object) {
 const query = laboratoryId ? '?' + new URLSearchParams({laboratoryId}) : ''
 return request<SampleDTO>('/samples/' + encodeURIComponent(id) + action + query, {
  method:'POST', body:payload && JSON.stringify(payload),
 })
}
export const laboratoriesService=futureResource<LaboratoryDTO>('/laboratories')
export const plansService=futureResource<PlanDTO>('/plans')
export const subscriptionsService=futureResource<SubscriptionDTO>('/subscriptions')
export type PublicReport = {
 identification:string; signatureStatus:'VERIFIED'; issuedAt?:string; downloadUrl:string;
 documentStatus?:'CURRENT'|'SUPERSEDED'; currentCode?:string;
}
export const publicReportsService = {
 async verify(code: string): Promise<PublicReport> {
  const path = '/public/reports/' + encodeURIComponent(code)
  const report = await request<Omit<PublicReport,'downloadUrl'>>(path, {}, {authenticated:false})
  if (report.signatureStatus !== 'VERIFIED') throw new Error('Não foi possível confirmar a assinatura.')
  return {...report,downloadUrl:API_URL + path + '/pdf'}
 },
}
