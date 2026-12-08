import { request } from './api'

export type Parameter={name:string;unit:string;required:boolean;level:'POINT'|'SAMPLE'}
export type FieldProfile={collectionType:string;parameters:Parameter[]}
export type Measurement={parameter:string;sampleId?:string;value?:string;notApplicable?:true;measuredAt?:string;equipmentId?:string;equipment?:{id:string;code:string;name:string};unit?:string;author?:{name:string}}
export type FieldRecord={
 collectorName?:string;conditions?:string;rainToday:string;rainYesterday:string;measurements:Measurement[]
}
export type BoxReceipt={arrivedAt:string;temperature?:string;condition:string;storage:string;author?:{name:string}}
export type Arrival={routeId:string;temperature?:string;storage?:string;receivedBottles:number[];discrepancy?:string}
export type FieldVisit={location:string;locality:string|null;fieldRecord:FieldRecord|null;collectedAt?:string|null;bottles:number[];
 route:{id:string;name:string|null;boxReceipt:BoxReceipt|null}}
export const conditionOptions={YES:'Sim',NO:'Não',UNKNOWN:'Não informado',NOT_APPLICABLE:'Não se aplica'} as const
export const fieldDateTime=(value:string)=>new Date(value).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})

function send<T>(path:string,lab?:string,method='GET',body?:object){
 const query=lab?'?'+new URLSearchParams({laboratoryId:lab}):''
 return request<T>('/collection-routes/'+path+query,{method,body:body&&JSON.stringify(body)})
}
export type CorrectionKind='FIELD'|'BOX'|'INSPECTION'
export type AuditCorrection={id:string;authorName:string;recordedAt:string;reason:string;description:string}
export const fieldOperations={
 corrections:(kind:CorrectionKind,id:string,lab?:string)=>send<AuditCorrection[]>('corrections/'+kind+'/'+id,lab),
 addCorrection:(kind:CorrectionKind,id:string,body:{reason:string;description:string},lab?:string)=>
  send<AuditCorrection>('corrections/'+kind+'/'+id,lab,'POST',body),
 profiles:(lab?:string)=>send<FieldProfile[]>('field-profiles',lab),
 saveProfile:(body:FieldProfile,lab?:string)=>send<FieldProfile>('field-profiles',lab,'PUT',body),
 receiveBox:(id:string,body:BoxReceipt,lab?:string)=>send<void>(id+'/receive-box',lab,'POST',body),
 recollect:(id:string,body:object,lab?:string)=>send<{routeId:string;sampleId:string;identification:string}>('recollection/'+id,lab,'POST',body),
}
