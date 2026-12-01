import type { ServiceOrderRepository } from '../../repositories/prisma/Iprisma/service-order-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { requireRecord, type Scope } from '../laboratory/scope.js'

import { serviceOrderDetail } from './service-order-detail.js'

export class CompleteServiceOrderVisitUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<ServiceOrderRepository, 'order' | 'completeVisit'>,
  ) {}

  async execute(scope: Scope, id: string) {
    const laboratoryId = await this.auth.tenant(scope.actor, scope.laboratoryId)
    requireRecord(await this.repository.order(laboratoryId, id))
    await this.repository.completeVisit(laboratoryId, id)
    return serviceOrderDetail(this.repository, laboratoryId, id)
  }
}
