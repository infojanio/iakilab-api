import type { ServiceOrderData, ServiceOrderRepository } from '../../repositories/prisma/Iprisma/service-order-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { requireRecord, type Scope } from '../laboratory/scope.js'

export class CreateServiceOrderUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<ServiceOrderRepository, 'createOrder'>,
  ) {}

  async execute(scope: Scope, data: ServiceOrderData) {
    const laboratoryId = await this.auth.tenant(scope.actor, scope.laboratoryId)
    return requireRecord(await this.repository.createOrder(laboratoryId, data))
  }
}
