import { AppError } from '../../domain.js'
import type { SamplesRepository } from '../../repositories/prisma/Iprisma/samples-repository.js'
import type { ServiceOrderRepository } from '../../repositories/prisma/Iprisma/service-order-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { requireRecord, type Scope } from '../laboratory/scope.js'

import { serviceOrderDetail } from './service-order-detail.js'

export class AttachSampleToServiceOrderUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<ServiceOrderRepository, 'order' | 'attachSample'>,
    private samples: Pick<SamplesRepository, 'sample'>,
  ) {}

  async execute(scope: Scope, orderId: string, recordId: string) {
    const laboratoryId = await this.auth.tenant(scope.actor, scope.laboratoryId)
    requireRecord(await this.repository.order(laboratoryId, orderId))
    requireRecord(await this.samples.sample(laboratoryId, recordId))
    const attached = await this.repository.attachSample(laboratoryId, orderId, recordId)
    if (!attached) throw new AppError(409, 'SERVICE_ORDER_LINK_CONFLICT')
    return serviceOrderDetail(this.repository, laboratoryId, orderId)
  }
}
