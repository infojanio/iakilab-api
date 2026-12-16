import type { DocumentArchive } from './document-archive'
import type { Arrival, FieldVisit } from '../services/field-operations'
import type {ReportKind, StructuredReportDraftDTO} from './report-draft'
export type ReportStatus = 'RASCUNHO' | 'AGUARDANDO_VALIDACAO' | 'VALIDADO' | 'ASSINADO'
export type AnalysisResult = { parameter: string; result: string; unit: string; reference: string }
// Campos preservados do contrato Report LabMoura. Confirmar schema no backend antes de habilitar gravação.
export type Report = {
 emissionStatus?:'DRAFT'|'AWAITING_VALIDATION'|'VALIDATED'|'ISSUED'
 archive?: DocumentArchive;
 revision?:number; issuanceFailureCode?:string; publicCode?:string; signatureStatus?:'NOT_REQUESTED'|'PENDING'|'FAILED'|'VERIFIED'; reportKind?:ReportKind; draftData?:Partial<StructuredReportDraftDTO>;
 id: string; identification?: string; laboratoryId?: string; serviceOrderId?: string; rectifiesId?: string; status?: ReportStatus;
 createdAt?: string; customerName?: string; document?: string; address?: string;
 phone?: string; email?: string; technicianName?: string; sampleOrigin?: string;
 sampleType?: string; entryDate?: string; collectionDate?: string; collectionTime?: string;
 collectionAgent?: string; analysisResults?: AnalysisResult[] | unknown; notes?: string;
 sampleImageUrls?: string[]; signedPdfUrl?: string; originalPdfUrl?: string;
 validationHistory?: {date:string; description:string; reason?:string}[];
}
export type ReportsPage = { reports: Report[]; totalPages: number; total?: number }
export type ReportsFilter = { page?: number; perPage?: number; startDate?: string; endDate?: string; search?: string; status?: ReportStatus }
export type CreateReportDTO = Omit<Report, 'id' | 'createdAt' | 'signedPdfUrl'>
export type Role = 'SUPER_ADMIN' | 'ADMIN' | 'ANALISTA'
export type User = {id:string; name:string; email:string; role:Role; laboratoryId?:string; laboratoryName?:string}
export type ClientDTO = {personType?:'PF'|'PJ'|null;tradeName?:string|null;id:string; laboratoryId:string; name:string; document:string; email:string; phone:string; address:string}
export type InspectionDecision = 'ACCEPTED' | 'ACCEPTED_WITH_RESERVATION' | 'REJECTED'
export type SampleDTO = {
 id:string; laboratoryId:string; identification:string; type:string; origin:string; collectedAt:string; status:string; analyses:string[]
 fieldCollection?:boolean
 fieldBottles?:number[]
 fieldVisits?:FieldVisit[]
 receptionData?:Arrival|null
 recollectionResolvedAt?:string|null
 recollectionHistory?:{id:string;identification:string;inspectionDecision?:InspectionDecision|null;inspectionReason?:string|null;routeId?:string|null}[]
 externalIdentification?:string|null
 collectionOrigin?:{locality:string|null;location:string;route:{id:string;name:string|null}}
 collectionPoint?:string|null; property?:string|null; plot?:string|null; depth?:string|null
 active?:boolean; serviceOrderId?:string|null; inspectionDecision?:InspectionDecision|null; receivedAt?:string|null
 receivedByName?:string|null; arrivalCondition?:string|null; inspectionReason?:string|null
 analysisEquipment?: {id:string;code:string;name:string;parameter?:string;at:string;analyst?:{name:string};state:{metrological:string}}[] | null
 analysisStartedAt?:string|null; analysisResult?:string|null
}
export type LaboratoryDTO = {city?:string|null; phone?:string|null; avatarUrl?:string|null; id:string; name:string; document:string; responsible:string; planId:string; subscriptionStatus:string;active?:boolean}
export type PlanDTO = {id:string; name:string; price:number; durationDays?:number; users:number|null; reports:number|null; storageGB:number|null; storageBytes?:string|null; features:string[];active?:boolean}
export type SubscriptionDTO = {id:string; laboratoryId:string; planId:string; startsAt:string; expiresAt:string; status:string; autoRenew:boolean; situation?:string; cancelAtPeriodEnd?:boolean}
