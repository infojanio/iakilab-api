import { makeGetPublicReportUseCase } from './make-get-public-report-use-case.js'
import { makeDownloadPublicReportUseCase } from './make-download-public-report-use-case.js'
import { makeDownloadLegacyReportUseCase } from './make-download-legacy-report-use-case.js'
import { makeStartRectificationUseCase } from './make-start-rectification-use-case.js'
import { makeRectificationHistoryUseCase } from './make-rectification-history-use-case.js'
import { makeIssueReportUseCase } from './make-issue-report-use-case.js'
import { makeGetSignerStatusUseCase } from './make-get-signer-status-use-case.js'
import { makeConfigureA1UseCase } from './make-configure-a1-use-case.js'
import { makeResolveSigner } from '../reports/resolve-signer.js'
import type { A1CredentialStore } from '../../lib/a1-credential-store.js'
import type { A1Config } from '../../lib/pdf-a1.js'
import type { LocalPdfStorage, PdfStorage } from '../../lib/pdf-storage.js'
import type { ReportIssuanceRepository } from '../../repositories/prisma/Iprisma/report-issuance-repository.js'
import type { ReportsRepository } from '../../repositories/prisma/Iprisma/reports-repository.js'
import type { GetLaboratoryProfileUseCase } from '../users/get-laboratory-profile.js'
import type { AuthService } from '../auth/auth-service.js'

export function makeReportIssuanceUseCases(
  auth: AuthService,
  getLaboratoryProfile: GetLaboratoryProfileUseCase,
  reports: ReportsRepository,
  repository: ReportIssuanceRepository,
  storage: LocalPdfStorage,
  config?: ReadonlyMap<string, A1Config>,
  configurationInvalid = false,
  credentials?: A1CredentialStore,
  rectificationEnabled = false,
  downloads: PdfStorage = storage,
) {
  const resolveSigner = makeResolveSigner(config, configurationInvalid, credentials)
  return {
    issue: makeIssueReportUseCase(
      getLaboratoryProfile,
      reports,
      repository,
      storage,
      resolveSigner,
      rectificationEnabled,
    ),
    getSignerStatus: makeGetSignerStatusUseCase(auth, resolveSigner, credentials),
    configureA1: makeConfigureA1UseCase(auth, credentials),
    rectification: {
      startRectification: makeStartRectificationUseCase(
        auth,
        reports,
        repository,
        rectificationEnabled,
      ),
      rectificationHistory: makeRectificationHistoryUseCase(
        auth,
        reports,
        repository,
        rectificationEnabled,
      ),
    },
    publicReport: makePublicReportUseCases(repository, downloads),
  }
}

export function makePublicReportUseCases(
  repository: ReportIssuanceRepository,
  storage: PdfStorage,
) {
  return {
    getPublicReport: makeGetPublicReportUseCase(repository, storage),
    downloadPublicReport: makeDownloadPublicReportUseCase(repository, storage),
    downloadLegacyReport: makeDownloadLegacyReportUseCase(repository, storage),
  }
}
