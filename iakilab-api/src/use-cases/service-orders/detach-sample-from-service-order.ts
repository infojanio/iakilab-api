import type { ServiceOrderRepository } from '../../repositories/prisma/Iprisma/service-order-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { AppError } from '../../domain.js'
import type { Scope } from '../laboratory/scope.js'
import { serviceOrderDetail } from './service-order-detail.js'

export class DetachSampleFromServiceOrderUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<ServiceOrderRepository, 'order' | 'detachSample'>,
  ) {}

  async execute(scope: Scope, orderId: string, sampleId: string) {
    const laboratoryId = await this.auth.tenant(scope.actor, scope.laboratoryId)
    if (!(await this.repository.detachSample(laboratoryId, orderId, sampleId)))
      throw new AppError(404, 'RECORD_NOT_FOUND')
    return serviceOrderDetail(this.repository, laboratoryId, orderId)
  }
}
