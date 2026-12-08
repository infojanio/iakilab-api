import { AppError } from '../../domain.js'
import type { OrderCollectionCheckpoint, OrderReception, ServiceOrderRepository } from '../../repositories/prisma/Iprisma/service-order-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import type { Scope } from '../laboratory/scope.js'
import { serviceOrderDetail } from './service-order-detail.js'

export class ReceiveServiceOrderUseCase {
  constructor(private auth: AuthService, private repository: ServiceOrderRepository) {}

  async execute(scope: Scope, id: string, input: OrderReception | { checkpoint: OrderCollectionCheckpoint; routeIds: string[] }) {
    if (scope.actor.role === 'SUPER_ADMIN') throw new AppError(403, 'ROLE_NOT_ALLOWED')
    const laboratoryId = await this.auth.tenant(scope.actor, scope.laboratoryId)
    const { id: userId, name } = scope.actor.user
    if ('checkpoint' in input) {
      await this.repository.confirmCollection(laboratoryId, id, input.checkpoint, input.routeIds)
      return serviceOrderDetail(this.repository, laboratoryId, id)
    }
    await this.repository.receiveOrder(laboratoryId, id, input, { id: userId, name })
    return serviceOrderDetail(this.repository, laboratoryId, id)
  }
}
