import { request } from './api'

export type BenchField = {key:string;label:string;unit:string;required:boolean;alternativeUnit?:string;dualUnit?:boolean;decimals?:number;group?:'PHYSICOCHEMICAL'|'BACTERIOLOGICAL';reference?:string;referenceA?:string;referenceB?:string;method?:string}
export type MethodDefinition = {
 kind:'DIRECT'|'SOIL'|'PIGMENTS';name:string;reference:string;criteria:string;decimals:number
 reportPanel?:'TREATED_WATER'|'SOIL_PRIMARY';parameters?:BenchField[];sodium?:boolean;massUnits?:boolean;ratios?:boolean
 minimum?:string;maximum?:string;acceptOutOfRange?:boolean
}
export type Method = {
 id:string;familyId:string;version:number;revision:number;stage:'DRAFT'|'REVIEW'|'APPROVED'|'ARCHIVED'
 definition:MethodDefinition;fields:BenchField[];reason:string;approvedBy?:string;approvedAt?:string
 evidence?:{calculation:Calculation;expected:Record<string,string>}
}
export type BenchResultDetail={method:string;unit:string;date:string;origin:'INSTRUMENT'|'FIELD'|'WORKSHEET'|'BENCH';reason?:string;sourceId?:string}
export type BenchReadings={cells:Record<string,string>;date:string;notes:string;details?:Record<string,BenchResultDetail>;soilSource?:{assayId:string;revision:number}}
export type Calculation={
 original:BenchReadings;results:{key:string;label:string;unit:string;raw:string|null;display:string|null;reason?:string;method?:string;reference?:string;assayDate?:string;origin?:string;disposition?:string}[]
 missing:string[];errors:Record<string,string>;alerts:string[];blocked:boolean;memory:unknown;cells:unknown
}
export type BatchResult={saved:boolean;rows:{assayId:string;sampleId:string;calculation:Calculation}[]}
export type Assay={
 id:string;sampleId:string;methodId:string;revision:number;parameterKeys?:string[]
 records:{revision:number;stage:'DRAFT'|'IN_REVIEW'|'RETURNED'|'APPROVED';snapshot:Calculation;actorId:string;recordedAt:string;note?:string}[]
}
export type BenchSample={
 id:string;identification:string;type:string;depth?:string;inspectionDecision?:string;inspectionReason?:string;fieldReadings?:{id:string;key:string;parameter:string;value:string;date:string;unit:string}[];benchAssays:Assay[]
}
export type Projection={
 assayId:string;sampleId:string;methodId:string;methodVersion:number;revision:number;approved:boolean;sampleIdentification?:string;pendingParameters?:string[]
 rows:{id:string;parameter:string;unit:string;result:string;method:string;assayDate:string;group:'SOIL'|'PHYSICOCHEMICAL'|'BACTERIOLOGICAL';parameterKey?:string;reference?:string;origin?:BenchResultDetail['origin'];sourceId?:string;disposition?:string}[]
}
export type BenchView={
 canReview:boolean;canManage:boolean;methods:Method[];templates:{definition:MethodDefinition;fields:BenchField[]}[]
 order?:{id:string;number:string;samples:BenchSample[]}
}
export const benchMatrix=(definition:MethodDefinition)=>definition.kind==='SOIL'||definition.reportPanel==='SOIL_PRIMARY'?'SOIL':'WATER'
export const benchMatrixLabels={WATER:'Água e efluentes',SOIL:'Solo'}

export const emptyReadings=():BenchReadings=>({cells:{},date:'',notes:''})
export function benchService(lab?:string) {
 const query=new URLSearchParams(lab?{laboratoryId:lab}:{})
 const path='/bench?'+query
 return {
  get(orderId?:string) {return request<BenchView>(path+(orderId?(lab?'&':'')+'orderId='+encodeURIComponent(orderId):''))},
  send<T=unknown>(body:object) {return request<T>(path,{method:'POST',body:JSON.stringify(body)})},
  projection(orderId:string,sampleIds:string[]) {return this.send<Projection[]>({action:'projection',orderId,sampleIds})},
 }
}
