import type { ServiceOrderRepository } from '../../repositories/prisma/Iprisma/service-order-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { CreateServiceOrderUseCase } from '../service-orders/create-service-order.js'

export function makeCreateServiceOrderUseCase(
  auth: AuthService,
  repository: Pick<ServiceOrderRepository, 'createOrder'>,
) {
  return new CreateServiceOrderUseCase(auth, repository)
}
