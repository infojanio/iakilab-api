import { makePlatformBackupUseCase } from './make-platform-backup-use-case.js'
import { PrismaDocumentArchive } from '../../repositories/prisma/prisma-document-archive.js'
import { PrismaOfficialOrderRepository } from '../../repositories/prisma/prisma-official-order-repository.js'
import { makeOfficialOrderUseCase } from './make-official-order-use-case.js'
import { r2Archive } from '../../lib/r2-archive.js'
import { PrismaBenchRepository } from '../../repositories/prisma/prisma-bench-repository.js'
import { PrismaInventoryRepository } from '../../repositories/prisma/prisma-inventory-repository.js'
import { PrismaAnalysisWorklistRepository } from '../../repositories/prisma/prisma-analysis-worklist-repository.js'
import { PrismaSoilAnalysisRepository } from '../../repositories/prisma/prisma-soil-analysis-repository.js'
import { makeSmtpRecoveryMailer } from '../../lib/smtp-recovery-mailer.js'
import { makeCollectionPreparationUseCase } from './make-collection-preparation-use-case.js'
import { PrismaCollectionPreparationRepository } from '../../repositories/prisma/prisma-collection-preparation-repository.js'
import { PrismaFieldOperationsRepository } from '../../repositories/prisma/prisma-field-operations-repository.js'
import { makeFieldOperationsUseCase } from './make-field-operations-use-case.js'
import { PrismaCollectionPlanningRepository } from '../../repositories/prisma/prisma-collection-planning-repository.js'
import { makeCollectionPlanningUseCase } from './make-collection-planning-use-case.js'
import { PrismaCollectionRoutesRepository } from '../../repositories/prisma/prisma-collection-routes-repository.js'
import { makeCollectionRoutesUseCase } from './make-collection-routes-use-case.js'
import { PrismaServiceOrderRepository } from '../../repositories/prisma/prisma-service-order-repository.js'
import { join } from 'node:path'
import { A1CredentialStore } from '../../lib/a1-credential-store.js'
import type { Config } from '../../config.js'
import { PrismaReportIssuanceRepository } from '../../repositories/prisma/prisma-report-issuance-repository.js'
import { makeReportIssuanceUseCases } from './make-report-issuance-use-cases.js'
import bcrypt from 'bcryptjs'
import { prisma } from '../../lib/prisma.js'
import { PrismaAuthRepository } from '../../repositories/prisma/prisma-auth-repository.js'
import { PrismaReportsRepository } from '../../repositories/prisma/prisma-reports-repository.js'
import { makeAuthServices } from './make-auth-services.js'
import { makeReportReadingUseCases } from './make-report-reading-use-cases.js'
import { LocalPdfStorage } from '../../lib/pdf-storage.js'

import { PrismaClientsRepository } from '../../repositories/prisma/prisma-clients-repository.js'
import { PrismaSamplesRepository } from '../../repositories/prisma/prisma-samples-repository.js'
import { PrismaDashboardRepository } from '../../repositories/prisma/prisma-dashboard-repository.js'
import { PrismaReportDraftsRepository } from '../../repositories/prisma/prisma-report-drafts-repository.js'
import { PrismaUsersRepository } from '../../repositories/prisma/prisma-users-repository.js'
import { PrismaLaboratoriesRepository } from '../../repositories/prisma/prisma-laboratories-repository.js'
import { PrismaPlansRepository } from '../../repositories/prisma/prisma-plans-repository.js'
import { PrismaSubscriptionsRepository } from '../../repositories/prisma/prisma-subscriptions-repository.js'
import { makePlatformUseCases } from './make-platform-use-cases.js'
import { makeLaboratoryUseCases } from './make-laboratory-use-cases.js'
const { hash } = bcrypt

export async function makeServices(config: Config) {
  const authentication = makeAuthServices(
    new PrismaAuthRepository(prisma),
    await hash('dummy-password-never-used-to-login', 12),
    makeSmtpRecoveryMailer(config.origins),
  )
  const { auth } = authentication
  const reports = new PrismaReportsRepository(prisma)
  const storage = new LocalPdfStorage(config.storageRoot)
  const archive = new PrismaDocumentArchive(prisma)
  const remote = config.documentArchive?.remote && r2Archive(config.documentArchive.remote)
  const downloads = remote ? archive.recoverableStorage(storage, remote) : storage
  const archivePrefix = config.documentArchive?.prefix
  const a1 = config.a1Management
  const credentials =
    a1 && new A1CredentialStore(join(config.storageRoot, '.a1'), a1.key, a1.python, a1.publicOrigin)
  return {
    authentication,
    platformBackup: makePlatformBackupUseCase(config),
    processDocumentArchive: remote ? () => archive.processNext(storage, remote) : undefined,
    collectionPreparation: makeCollectionPreparationUseCase(auth, new PrismaCollectionPreparationRepository(prisma), storage),
    fieldOperations: makeFieldOperationsUseCase(auth,new PrismaFieldOperationsRepository(prisma)),
    collectionPlanning: makeCollectionPlanningUseCase(auth,new PrismaCollectionPlanningRepository(prisma)),
    collections: makeCollectionRoutesUseCase(auth, new PrismaCollectionRoutesRepository(prisma)),
    reports: makeReportReadingUseCases(reports, downloads, archive),
    issuance: makeReportIssuanceUseCases(
      auth,
      authentication.getLaboratoryProfile,
      reports,
      new PrismaReportIssuanceRepository(prisma, archivePrefix),
      storage,
      config.a1ByLaboratory,
      config.a1ConfigurationInvalid,
      credentials,
      config.reportRectificationEnabled,
      downloads,
    ),
    platform: makePlatformUseCases({
      reports, downloads,
      users: new PrismaUsersRepository(prisma),
      laboratories: new PrismaLaboratoriesRepository(prisma),
      plans: new PrismaPlansRepository(prisma),
      subscriptions: new PrismaSubscriptionsRepository(prisma),
    }, authentication.forgotPassword),
    laboratory: makeLaboratoryUseCases(
      auth,
      authentication.getLaboratoryProfile,
      {
        inventory: new PrismaInventoryRepository(prisma),
        analysisWorklists: new PrismaAnalysisWorklistRepository(prisma),
        clients: new PrismaClientsRepository(prisma),
        samples: new PrismaSamplesRepository(prisma),
        soilAnalysis: new PrismaSoilAnalysisRepository(prisma),
        bench: new PrismaBenchRepository(prisma),
        pigmentAnalysis: new PrismaSoilAnalysisRepository(prisma, 'PIGMENTS'),
        dashboard: new PrismaDashboardRepository(prisma),
        drafts: new PrismaReportDraftsRepository(prisma, process.env.SOIL_ANALYSIS_PILOT_LAB_ID),
      },
      reports,
      storage,
      new PrismaServiceOrderRepository(prisma),
      makeOfficialOrderUseCase(auth, new PrismaOfficialOrderRepository(prisma, archivePrefix), storage, downloads),
    ),
  }
}
