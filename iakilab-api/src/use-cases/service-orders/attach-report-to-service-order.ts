import { AppError } from '../../domain.js'
import type { ReportsRepository } from '../../repositories/prisma/Iprisma/reports-repository.js'
import type { ServiceOrderRepository } from '../../repositories/prisma/Iprisma/service-order-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { requireRecord, type Scope } from '../laboratory/scope.js'

import { serviceOrderDetail } from './service-order-detail.js'

export class AttachReportToServiceOrderUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<ServiceOrderRepository, 'order' | 'attachReport'>,
    private reports: Pick<ReportsRepository, 'find'>,
  ) {}

  async execute(scope: Scope, orderId: string, recordId: string) {
    const laboratoryId = await this.auth.tenant(scope.actor, scope.laboratoryId)
    requireRecord(await this.repository.order(laboratoryId, orderId))
    requireRecord(await this.reports.find(laboratoryId, recordId))
    const attached = await this.repository.attachReport(laboratoryId, orderId, recordId)
    if (!attached) throw new AppError(409, 'SERVICE_ORDER_LINK_CONFLICT')
    return serviceOrderDetail(this.repository, laboratoryId, orderId)
  }
}
