import type { PdfStorage } from '../../lib/pdf-storage.js'
import type { ReportExportRepository } from '../../repositories/prisma/Iprisma/report-export-repository.js'
import { makeExportLaboratoryReports } from './make-export-laboratory-reports.js'
import { makeManageLaboratoryRegistrationUseCase } from './make-manage-laboratory-registration-use-case.js'
import { makeManagePlatformMembershipUseCase } from './make-manage-platform-membership-use-case.js'
import { makeChangeSubscriptionUseCase } from './make-change-subscription-use-case.js'
import { makeSendFirstAccessUseCase } from './make-send-first-access-use-case.js'
import type { ForgotPasswordUseCase } from '../auth/forgot-password.js'
import type { UsersRepository } from '../../repositories/prisma/Iprisma/users-repository.js'
import type { LaboratoriesRepository } from '../../repositories/prisma/Iprisma/laboratories-repository.js'
import type { PlansRepository } from '../../repositories/prisma/Iprisma/plans-repository.js'
import type { SubscriptionsRepository } from '../../repositories/prisma/Iprisma/subscriptions-repository.js'
import { makeListLaboratoriesUseCase } from './make-list-laboratories-use-case.js'
import { makeCreateLaboratoryUseCase } from './make-create-laboratory-use-case.js'
import { makeListPlansUseCase } from './make-list-plans-use-case.js'
import { makeCreatePlanUseCase } from './make-create-plan-use-case.js'
import { makeUpdatePlanUseCase } from './make-update-plan-use-case.js'
import { makeListSubscriptionsUseCase } from './make-list-subscriptions-use-case.js'
import { makeCreateSubscriptionUseCase } from './make-create-subscription-use-case.js'

import { makeCreateUserUseCase } from './make-create-user-use-case.js'
import { makeUpdateUserUseCase } from './make-update-user-use-case.js'
import { makeDeleteUserUseCase } from './make-delete-user-use-case.js'

type PlatformRepositories = {
  reports: ReportExportRepository
  downloads: PdfStorage
  users: UsersRepository
  laboratories: LaboratoriesRepository
  plans: PlansRepository
  subscriptions: SubscriptionsRepository
}

export function makePlatformUseCases(repositories: PlatformRepositories, recovery?: ForgotPasswordUseCase) {
  const firstAccess = makeSendFirstAccessUseCase(repositories.users, recovery)
  return {
    users: {
      createUser: makeCreateUserUseCase(repositories.users, firstAccess),
      updateUser: makeUpdateUserUseCase(repositories.users),
      deleteUser: makeDeleteUserUseCase(repositories.users),
    },
    laboratories: {
      exportReports: makeExportLaboratoryReports(repositories.reports, repositories.downloads),
      firstAccess,
      membership: makeManagePlatformMembershipUseCase(repositories.users),
      registration: makeManageLaboratoryRegistrationUseCase(repositories.laboratories),
      listLaboratories: makeListLaboratoriesUseCase(repositories.laboratories),
      createLaboratory: makeCreateLaboratoryUseCase(repositories.laboratories, firstAccess),
    },
    plans: {
      listPlans: makeListPlansUseCase(repositories.plans),
      createPlan: makeCreatePlanUseCase(repositories.plans),
      updatePlan: makeUpdatePlanUseCase(repositories.plans),
    },
    subscriptions: {
      changeSubscription: makeChangeSubscriptionUseCase(repositories.subscriptions),
      listSubscriptions: makeListSubscriptionsUseCase(repositories.subscriptions),
      createSubscription: makeCreateSubscriptionUseCase(repositories.subscriptions),
    },
  }
}
