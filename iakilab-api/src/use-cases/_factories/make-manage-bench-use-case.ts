import type { BenchRepository } from '../../repositories/prisma/Iprisma/bench-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { ManageBenchUseCase } from '../bench/manage-bench.js'

export function makeManageBenchUseCase(auth:AuthService,repository:BenchRepository) {
  return new ManageBenchUseCase(auth,repository)
}
