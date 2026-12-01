import type { ServiceOrderRepository } from '../../repositories/prisma/Iprisma/service-order-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { type Scope } from '../laboratory/scope.js'

import { serviceOrderDetail } from './service-order-detail.js'

export class GetServiceOrderUseCase {
  constructor(
    private auth: AuthService,
    private repository: ServiceOrderRepository,
  ) {}

  async execute(scope: Scope, id: string) {
    return serviceOrderDetail(
      this.repository,
      await this.auth.tenant(scope.actor, scope.laboratoryId),
      id,
    )
  }
}
