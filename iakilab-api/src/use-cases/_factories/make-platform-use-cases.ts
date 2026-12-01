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
  users: UsersRepository
  laboratories: LaboratoriesRepository
  plans: PlansRepository
  subscriptions: SubscriptionsRepository
}

export function makePlatformUseCases(repositories: PlatformRepositories) {
  return {
    users: {
      createUser: makeCreateUserUseCase(repositories.users),
      updateUser: makeUpdateUserUseCase(repositories.users),
      deleteUser: makeDeleteUserUseCase(repositories.users),
    },
    laboratories: {
      listLaboratories: makeListLaboratoriesUseCase(repositories.laboratories),
      createLaboratory: makeCreateLaboratoryUseCase(repositories.laboratories),
    },
    plans: {
      listPlans: makeListPlansUseCase(repositories.plans),
      createPlan: makeCreatePlanUseCase(repositories.plans),
      updatePlan: makeUpdatePlanUseCase(repositories.plans),
    },
    subscriptions: {
      listSubscriptions: makeListSubscriptionsUseCase(repositories.subscriptions),
      createSubscription: makeCreateSubscriptionUseCase(repositories.subscriptions),
    },
  }
}
