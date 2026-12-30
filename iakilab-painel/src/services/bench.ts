import { request } from './api'

export type BenchField = {detectionLimit?:string;quantificationLimit?:string;inputs?:{key:string;primary:string}[];expression?:'NUMERIC'|'VISUAL'|'LIMIT'|'PRESENCE'|'NMP'|'UFC';precision?:number;volume?:string;key:string;label:string;unit:string;required:boolean;alternativeUnit?:string;dualUnit?:boolean;decimals?:number;group?:'PHYSICOCHEMICAL'|'BACTERIOLOGICAL';reference?:string;referenceA?:string;referenceB?:string;method?:string}
export type MethodDefinition = {
 formulaNote?:string;qualityControl?:string
 kind:'DIRECT'|'SOIL'|'PIGMENTS';name:string;reference:string;criteria:string;decimals:number
 templateId?:string;reportPanel?:'WATER'|'TREATED_WATER'|'SOIL_PRIMARY';parameters?:BenchField[];sodium?:boolean;massUnits?:boolean;ratios?:boolean
 minimum?:string;maximum?:string;acceptOutOfRange?:boolean
}
export type Method = {
 id:string;familyId:string;version:number;revision:number;stage:'DRAFT'|'REVIEW'|'APPROVED'|'ARCHIVED'
 _count?:{assays:number};definition:MethodDefinition;fields:BenchField[];serviceFields?:BenchField[];reason:string;approvedBy?:string;approvedAt?:string
 evidence?:{kind?:'CALCULATION';calculation:Calculation;expected:Record<string,string>}|{kind:'DOCUMENT';sourceRevision:number;recordedAt:string;actorId:string;definition:MethodDefinition}
}
export type BenchResultDetail={deviceId?:string;batchCode?:string;method:string;executedMethodId?:string;changeReason?:string;unit:string;date:string;origin:'INSTRUMENT'|'FIELD'|'WORKSHEET'|'BENCH';reason?:string;sourceId?:string}
export type BenchReadings={environment?:'lentic'|'intermediate'|'lotic';cells:Record<string,string>;date:string;notes:string;details?:Record<string,BenchResultDetail>;soilSource?:{assayId:string;revision:number}}
export type Calculation={
 original:BenchReadings;results:{key:string;label:string;unit:string;evaluation?:string;raw:string|null;display:string|null;reason?:string;method?:string;reference?:string;assayDate?:string;origin?:string;disposition?:string}[]
 missing:string[];errors:Record<string,string>;alerts:string[];blocked:boolean;memory:unknown;cells:unknown
}
export type BatchResult={saved:boolean;rows:{assayId:string;sampleId:string;calculation:Calculation}[]}
export type Assay={
 stockMovements?:{actorName:string;quantity:string;assayRevision:number;lot:{code:string;item:{unit:string;name:string}}}[]
 packageId?:string;package?:BenchPackage;id:string;sampleId:string;methodId:string;revision:number;parameterKeys?:string[]
 records:{revision:number;stage:'DRAFT'|'IN_REVIEW'|'RETURNED'|'APPROVED';snapshot:Calculation;actorId:string;recordedAt:string;note?:string}[]
}
export type BenchSample={
 id:string;identification:string;type:string;depth?:string;inspectionDecision?:string;inspectionReason?:string;fieldReadings?:{id:string;key:string;parameter:string;value:string;date:string;unit:string}[];benchAssays:Assay[]
}
export type Projection={
parameters?:{key:string;position?:number;source?:string}[];packageId?:string;packageVersion?:number;packageSource?:string;potability?:boolean;methodName?:string;packageName?:string;resultKeys?:Record<string,string>;assayId:string;sampleId:string;methodId:string;methodVersion:number;revision:number;approved:boolean;sampleIdentification?:string;pendingParameters?:string[]
 rows:{quantificationLimit?:string;id:string;parameter:string;unit:string;result:string;method:string;assayDate:string;group:'SOIL'|'PHYSICOCHEMICAL'|'BACTERIOLOGICAL';parameterKey?:string;reference?:string;origin?:BenchResultDetail['origin'];sourceId?:string;disposition?:string}[]
}
export type BenchView={
 packages:BenchPackage[];canReview:boolean;canManage:boolean;methods:Method[];templates:{definition:MethodDefinition;fields:BenchField[];serviceFields?:BenchField[]}[]
 order?:{devices?:{id:string;code:string;name:string;parameters:{parameter:string}[];events:{kind:string;occurredAt:string}[]}[];contractedPackage?:BenchPackage|null;id:string;number:string;samples:BenchSample[]}
}
export const benchMatrix=(definition:MethodDefinition)=>definition.kind==='SOIL'||definition.reportPanel==='SOIL_PRIMARY'?'SOIL':'WATER'
export const benchMatrixLabels={WATER:'Água e efluentes',SOIL:'Solo'}

export const emptyReadings=():BenchReadings=>({cells:{},date:'',notes:''})
export function benchService(lab?:string) {
 const query=new URLSearchParams(lab?{laboratoryId:lab}:{})
 const path='/bench?'+query
 return {
  versions(){return request<BenchView>(path+(lab?'&':'')+'versions=all')},
  get(orderId?:string) {return request<BenchView>(path+(orderId?(lab?'&':'')+'orderId='+encodeURIComponent(orderId):''))},
  send<T=unknown>(body:object) {return request<T>(path,{method:'POST',body:JSON.stringify(body)})},
  projection(orderId:string,sampleIds:string[]) {return this.send<Projection[]>({action:'projection',orderId,sampleIds})},
 }
}

export type PackageItem={name:string;methodId?:string;familyId?:string;required:boolean;parameters:{
 noCriterionReason?:string;position?:number;analyticalMethod?:string;reportGroup?:string;criterion?:{basis?:{source:string;edition:string;condition:string;expression:string;unit:string};operator:string;item:string;lower?:string;upper?:string}
 key:string;unit:string;expression:string;required:boolean;reference:string;auxiliary?:boolean
}[]}
export type PackageDefinition={potability?:boolean;name:string;model?:string;context?:string;matrix:keyof typeof benchMatrixLabels;origin:string;purpose:string;source:string;
 validFrom?:string;validUntil?:string;items:PackageItem[]}
export type BenchPackage={id:string;familyId?:string;approvedAt?:string;version:number;definition:PackageDefinition}
export const outputs=(method:Method)=>method.serviceFields??(method.definition.reportPanel?method.fields:[])
export type Parameter=PackageItem['parameters'][number]
export const compatibleField=(p:Parameter,f:BenchField)=>f.key===p.key&&f.unit===p.unit&&(f.expression??'')===p.expression
export function eligibleVersions(item:PackageItem,methods:Method[]){
 return methods.filter(m=>m.stage==='APPROVED'&&m.familyId===item.familyId&&(!item.methodId||item.methodId===m.id)&&
  (item.parameters.length?item.parameters.every(p=>outputs(m).some(f=>compatibleField(p,f))):
    !m.definition.reportPanel&&(!item.methodId||!outputs(m).length)))
}
export const basicKeys=['ph','turbidity','apparentColor','conductivity','nitrate','totalIron','manganese','freeChlorine']
export function compose(fields:BenchField[],previous:Parameter[]=[],basic=false):Parameter[]{
 return fields.map(f=>previous.find(p=>compatibleField(p,f))??{
  key:f.key,unit:f.unit,expression:f.expression??'',required:basic?f.key!=='freeChlorine':f.required,reference:'',
 })
}
export function packageItem(name:string,method?:Method,required=true):PackageItem {
 return {name,required,familyId:method?.familyId,methodId:method?.id,parameters:method?compose(outputs(method)):[]}
}
export function inputsFor(method:Method,keys:string[]){
 return outputs(method).flatMap(f=>keys.includes(f.key)?f.inputs??[]:[])
}
export function planned(method:Method,assay:Assay,key:string){
 const keys=assay.parameterKeys
 if(!keys?.length)return true
 return method.definition.kind==='SOIL'?inputsFor(method,keys).some(v=>v.key===key):keys.includes(key)
}
export const fieldText=(field:BenchField)=>[field.label,field.unit||'Adimensional',field.method].filter(Boolean).join(' · ')
export function overlapLabels(items:{method?:Method;parameterKeys:string[]}[]){
 const seen=new Map<string,string>()
 const repeats=new Set<string>()
 for(const {method,parameterKeys} of items){
  if(!method)continue
  for(const field of outputs(method).filter(f=>parameterKeys.includes(f.key))){
   if(seen.has(field.key))repeats.add(field.label)
   seen.set(field.key,field.label)
  }
 }
 return [...repeats]
}
export function starters(matrix:PackageDefinition['matrix'],methods:Method[]){
 function link(id:string,name:string,required=true){
  const options=methods.filter(m=>m.definition.templateId===id&&m.stage==='APPROVED')
  const unique=new Set(options.map(m=>m.familyId)).size===1
  return packageItem(name,unique&&options.length===1?options[0]:undefined,required)
 }
 const base={matrix,source:'',origin:''}
 const water=link('well','Físico-químicos')
 water.parameters=water.parameters.filter(p=>basicKeys.includes(p.key)).map(p=>({...p,required:p.key!=='freeChlorine'}))
 const micro=link('microbiology','Microbiologia de água')
 return matrix==='WATER'?[
  {...base,name:'Água de poço',origin:'Poço',purpose:'Consumo humano',items:[water,{...micro,required:false}]},
  {...base,name:micro.name,purpose:'Avaliação microbiológica',items:[micro]},
  {...base,name:'Efluentes de rotina',origin:'Efluente',purpose:'Monitoramento',items:[link('effluent','Efluentes de rotina')]},
 ]:[{...base,name:'Fertilidade do solo',purpose:'Fertilidade',items:[link('soilPrimary','Resultados primários'),link('fertility','Indicadores')]}]
}
