import type { AuthService } from '../auth/auth-service.js'
import type { DashboardRepository } from '../../repositories/prisma/Iprisma/dashboard-repository.js'
import { type Scope } from '../laboratory/scope.js'

export class GetMetricsUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<DashboardRepository, 'metrics'>,
  ) {}

  async execute(scope: Scope) {
    return this.repository.metrics(await this.auth.tenant(scope.actor, scope.laboratoryId))
  }
}
