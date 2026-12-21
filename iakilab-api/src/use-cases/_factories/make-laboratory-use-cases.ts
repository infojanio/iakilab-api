import type { OfficialOrderUseCase } from '../service-orders/official-order.js'
import { makeManageBenchUseCase } from './make-manage-bench-use-case.js'
import type { BenchRepository } from '../../repositories/prisma/Iprisma/bench-repository.js'
import type { InventoryRepository } from '../../repositories/prisma/Iprisma/inventory-repository.js'
import { makeManageInventoryUseCase } from './make-manage-inventory-use-case.js'
import type { AnalysisWorklistRepository } from '../../repositories/prisma/Iprisma/analysis-worklist-repository.js'
import { makeAnalysisWorklistsUseCase } from './make-analysis-worklists-use-case.js'
import type { PigmentAnalysisRepository } from '../../repositories/prisma/Iprisma/pigment-analysis-repository.js'
import { makeManagePigmentAnalysisUseCase } from './make-manage-pigment-analysis-use-case.js'
import type { SoilAnalysisRepository } from '../../repositories/prisma/Iprisma/soil-analysis-repository.js'
import { makeManageSoilAnalysisUseCase } from './make-manage-soil-analysis-use-case.js'
import type { ServiceOrderRepository } from '../../repositories/prisma/Iprisma/service-order-repository.js'
import { makeCreateServiceOrderUseCase } from './make-create-service-order-use-case.js'
import { makeListServiceOrdersUseCase } from './make-list-service-orders-use-case.js'
import { makeGetServiceOrderUseCase } from './make-get-service-order-use-case.js'
import { makeReceiveServiceOrderUseCase } from './make-receive-service-order-use-case.js'
import { makeCompleteServiceOrderVisitUseCase } from './make-complete-service-order-visit-use-case.js'
import { makeAttachSampleToServiceOrderUseCase } from './make-attach-sample-to-service-order-use-case.js'
import { makeDetachSampleFromServiceOrderUseCase } from './make-detach-sample-from-service-order-use-case.js'
import { makeAttachReportToServiceOrderUseCase } from './make-attach-report-to-service-order-use-case.js'
import type { LocalPdfStorage } from '../../lib/pdf-storage.js'
import type { ClientsRepository } from '../../repositories/prisma/Iprisma/clients-repository.js'
import type { SamplesRepository } from '../../repositories/prisma/Iprisma/samples-repository.js'
import { makePdfTemplateUseCase } from './make-pdf-template-use-case.js'
import type { ReportDraftsRepository, PdfTemplateRepository } from '../../repositories/prisma/Iprisma/report-drafts-repository.js'
import type { DashboardRepository } from '../../repositories/prisma/Iprisma/dashboard-repository.js'
import type { ReportsRepository } from '../../repositories/prisma/Iprisma/reports-repository.js'
import type { GetLaboratoryProfileUseCase } from '../users/get-laboratory-profile.js'
import type { AuthService } from '../auth/auth-service.js'
import { makeListClientsUseCase } from './make-list-clients-use-case.js'
import { makeGetClientUseCase } from './make-get-client-use-case.js'
import { makeCreateClientUseCase } from './make-create-client-use-case.js'
import { makeUpdateClientUseCase } from './make-update-client-use-case.js'
import { makeArchiveClientUseCase } from './make-archive-client-use-case.js'
import { makeGetMetricsUseCase } from './make-get-metrics-use-case.js'
import { makeCreateDraftUseCase } from './make-create-draft-use-case.js'
import { makePreviewReportUseCase } from './make-preview-report-use-case.js'
import { makeImportReportPdfUseCase } from './make-import-report-pdf-use-case.js'
import { makeReplaceRectificationPdfUseCase } from './make-replace-rectification-pdf-use-case.js'
import { makeUpdateDraftUseCase } from './make-update-draft-use-case.js'
import { makeSubmitReportUseCase } from './make-submit-report-use-case.js'
import { makeValidateReportUseCase } from './make-validate-report-use-case.js'
import { makeReturnReportUseCase } from './make-return-report-use-case.js'
import { makeListSamplesUseCase } from './make-list-samples-use-case.js'
import { makeGetSampleUseCase } from './make-get-sample-use-case.js'
import { makePrintLabelsUseCase } from './make-print-labels-use-case.js'
import { makeCreateSampleUseCase } from './make-create-sample-use-case.js'
import { makeUpdateSampleUseCase } from './make-update-sample-use-case.js'
import { makeInspectSampleUseCase } from './make-inspect-sample-use-case.js'
import { makeStartSampleAnalysisUseCase } from './make-start-sample-analysis-use-case.js'
import { makeSaveSampleAnalysisUseCase } from './make-save-sample-analysis-use-case.js'
import { makeArchiveSampleUseCase } from './make-archive-sample-use-case.js'

type LaboratoryRepositories = {
  inventory?: InventoryRepository
  analysisWorklists?: AnalysisWorklistRepository
  clients: ClientsRepository
  samples: SamplesRepository
  pigmentAnalysis?: PigmentAnalysisRepository
  soilAnalysis?: SoilAnalysisRepository
  bench?: BenchRepository
  dashboard: DashboardRepository
  drafts: ReportDraftsRepository & PdfTemplateRepository
}

export function makeLaboratoryUseCases(
  auth: AuthService,
  getLaboratoryProfile: GetLaboratoryProfileUseCase,
  repositories: LaboratoryRepositories,
  reports: ReportsRepository,
  storage: LocalPdfStorage,
  orders?: ServiceOrderRepository,
  officialOrder?: OfficialOrderUseCase,
) {
  const pigmentAnalysis = repositories.pigmentAnalysis && makeManagePigmentAnalysisUseCase(auth, repositories.pigmentAnalysis, getLaboratoryProfile)
  return {
    inventory: repositories.inventory && makeManageInventoryUseCase(auth, repositories.inventory),
    analysisWorklists: repositories.analysisWorklists && makeAnalysisWorklistsUseCase(auth, repositories.analysisWorklists),
    orders: orders && {
      officialOrder,
      bench: repositories.bench && makeManageBenchUseCase(auth, repositories.bench),
      pigmentAnalysis,
      createServiceOrder: makeCreateServiceOrderUseCase(auth, orders),
      listServiceOrders: makeListServiceOrdersUseCase(auth, orders),
      getServiceOrder: makeGetServiceOrderUseCase(auth, orders),
      receiveServiceOrder: makeReceiveServiceOrderUseCase(auth, orders),
      completeServiceOrderVisit: makeCompleteServiceOrderVisitUseCase(auth, orders),
      attachSampleToServiceOrder: makeAttachSampleToServiceOrderUseCase(
        auth,
        orders,
        repositories.samples,
      ),
      detachSampleFromServiceOrder: makeDetachSampleFromServiceOrderUseCase(auth, orders),
      attachReportToServiceOrder: makeAttachReportToServiceOrderUseCase(auth, orders, reports),
    },
    clients: {
      listClients: makeListClientsUseCase(auth, repositories.clients),
      getClient: makeGetClientUseCase(auth, repositories.clients),
      createClient: makeCreateClientUseCase(auth, repositories.clients),
      updateClient: makeUpdateClientUseCase(auth, repositories.clients),
      archiveClient: makeArchiveClientUseCase(auth, repositories.clients),
    },
    samples: {
      pigmentAnalysis,
      soilAnalysis: repositories.soilAnalysis && makeManageSoilAnalysisUseCase(auth, repositories.soilAnalysis, getLaboratoryProfile),
      listSamples: makeListSamplesUseCase(auth, repositories.samples),
      getSample: makeGetSampleUseCase(auth, repositories.samples),
      printLabels: makePrintLabelsUseCase(auth, repositories.samples),
      createSample: makeCreateSampleUseCase(auth, repositories.samples),
      updateSample: makeUpdateSampleUseCase(auth, repositories.samples),
      inspectSample: makeInspectSampleUseCase(auth, repositories.samples),
      startSampleAnalysis: makeStartSampleAnalysisUseCase(auth, repositories.samples),
      saveSampleAnalysis: makeSaveSampleAnalysisUseCase(auth, repositories.samples),
      archiveSample: makeArchiveSampleUseCase(auth, repositories.samples),
    },
    dashboard: {
      getMetrics: makeGetMetricsUseCase(auth, repositories.dashboard),
    },
    drafts: {
      pdfTemplate: makePdfTemplateUseCase(auth, repositories.drafts),
      createDraft: makeCreateDraftUseCase(auth, repositories.drafts),
      previewReport: makePreviewReportUseCase(getLaboratoryProfile, reports),
      importReportPdf: makeImportReportPdfUseCase(auth, repositories.drafts, storage),
      replaceRectificationPdf: makeReplaceRectificationPdfUseCase(
        auth,
        repositories.drafts,
        reports,
        storage,
      ),
      updateDraft: makeUpdateDraftUseCase(auth, repositories.drafts, reports),
      submitReport: makeSubmitReportUseCase(auth, repositories.drafts, reports),
      validateReport: makeValidateReportUseCase(auth, repositories.drafts, reports),
      returnReport: makeReturnReportUseCase(auth, repositories.drafts, reports),
    },
  }
}
