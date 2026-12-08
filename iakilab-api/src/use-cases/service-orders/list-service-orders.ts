import type { ServiceOrderRepository } from '../../repositories/prisma/Iprisma/service-order-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { type Scope } from '../laboratory/scope.js'
import { serviceOrderNextStep } from './service-order-next-step.js'

export class ListServiceOrdersUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<ServiceOrderRepository, 'listOrders'>,
  ) {}

  async execute(scope: Scope) {
    const orders = await this.repository.listOrders(await this.auth.tenant(scope.actor, scope.laboratoryId))
    return orders.map((order) => {
      const { samples, reports, ...summary } = order
      return { ...summary, nextStep: serviceOrderNextStep({ visitCompletedAt: summary.visitCompletedAt, sampleOrigin: summary.sampleOrigin, operationalClosedAt: summary.operationalClosedAt, samples, reports }) }
    })
  }
}
