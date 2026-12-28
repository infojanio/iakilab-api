import type {CreateReportDTO} from './report'
export type ReportKind = 'WATER' | 'SOIL' | 'PDF_UPLOAD'
export type AnalysisGroup = 'PHYSICOCHEMICAL' | 'BACTERIOLOGICAL' | 'SOIL'
export type ParameterDefinition = {quantificationLimit?:string;id:string;parameter:string;unit:string;method:string;reference:string;group:AnalysisGroup}
export type DraftResult = ParameterDefinition & {result:string;assayDate:string;parameterKey?:string;origin?:'INSTRUMENT'|'FIELD'|'WORKSHEET'|'BENCH';sourceId?:string;disposition?:string}
export type SoilSampleDraft = {id:string;analyticalCode:string;identification:string;depth:string;originalIdentification?:string;property?:string;receivedDate?:string;results:Record<string,string>}
export type LaboratoryIdentity = {name:string;legalName:string;document:string;address:string;email:string;phone:string;logoUrl?:string}
// Contrato proposto para rascunhos da nova API, separado do POST legado que emite/assina.
export type OrderDraftSource = {orderId:string;requestId:string;sampleIds:string[];bench:Record<string,string>;calculations?:Record<string,number>;resultChoices?:Record<string,string>;assays?:Record<string,{sampleId:string;methodId:string;methodVersion:number;revision:number}>;soilAnalysisRequired?:true}
export type StructuredReportDraftDTO = CreateReportDTO & {
 reportKind:Exclude<ReportKind,'PDF_UPLOAD'>;templateVersion:'1';sheet?:{id:string;version:number;name:string};identification:string;
 municipality:string;requester:string;property:string;crop:string;resultSentDate:string;issuedDate:string;
 sampleLocality?:string;sampleMunicipality:string;latitude:string;longitude:string;arrivalTime:string;rainCondition:string;
 normativeReference:string;classification:string;methodology:string;recommendations:string;technicianRegistration:string;
 orderReference?:string;sampleCode?:string;sampleOriginalIdentification?:string;receiptRemarks?:string;
 orderSource?:OrderDraftSource;fieldResults?:DraftResult[];
 waterResults:DraftResult[];soilParameters:ParameterDefinition[];soilSamples:SoilSampleDraft[];
}
export type PdfImportDraftDTO = {reportKind:'PDF_UPLOAD';identification:string;customerName:string;laboratoryId?:string;notes:string;file:File}
