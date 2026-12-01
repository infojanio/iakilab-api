import type { Preparation } from '../../lib/collection-preparation-input.js'
import { AppError } from '../../domain.js'
import type { CollectionOutcome } from '@prisma/client'
import type { CollectionRoutesRepository, DispatchItems, PlannedStop, RoutePlan } from '../../repositories/prisma/Iprisma/collection-routes-repository.js'
import type { AuthService } from '../auth/auth-service.js'
import { requireRecord, type Scope } from '../laboratory/scope.js'

export type CollectionCommand =
  | { action: 'list'; month: string }
  | { action: 'candidates' }
  | { action: 'detail'; id: string }
  | { action: 'create'; plan: RoutePlan; stops: PlannedStop[] }
  | { action: 'edit'; id: string; plan: RoutePlan; stopIds: string[] }
  | { action: 'dispatch'; id: string; items: DispatchItems; preparation?: Preparation }
  | { action: 'executeStop'; id: string; stopId: string; outcome: CollectionOutcome; reason?: string }
  | { action: 'reschedule'; id: string; stopId: string; plan: RoutePlan }

export class ManageCollectionRoutesUseCase {
  constructor(private auth: AuthService, private repository: CollectionRoutesRepository) {}

  async execute(scope: Scope, command: CollectionCommand) {
    if (scope.actor.role === 'SUPER_ADMIN') throw new AppError(403, 'ROLE_NOT_ALLOWED')
  const lab = await this.auth.tenant(scope.actor, scope.laboratoryId)
    const detail = async (id: string) => requireRecord(await this.repository.detail(lab, id))
    if (command.action === 'candidates') return this.repository.candidates(lab)
    if (command.action === 'list') {
      const start = new Date(command.month + '-01T00:00:00Z')
      const end = new Date(start)
      end.setUTCMonth(start.getUTCMonth() + 1)
      return (await this.repository.list(lab, start, end)).map(({ stops, ...route }) => ({
        ...route, stopCount: stops.length, executedCount: stops.filter(stop => stop.outcome !== null).length,
      }))
    }
    if (command.action === 'create') return detail(await this.repository.create(lab, command.plan, command.stops))
    await detail(command.id)
    const actor = { name: scope.actor.user.name, at: new Date() }
    switch (command.action) {
      case 'edit': await this.repository.edit(lab, command.id, command.plan, command.stopIds); break
      case 'dispatch': await this.repository.dispatch(lab, command.id, command.items, actor, command.preparation); break
      case 'executeStop':
        await this.repository.executeStop(lab, command.id, command.stopId, command.outcome, command.reason, actor)
        break
      case 'reschedule': return detail(await this.repository.reschedule(lab, command.id, command.stopId, command.plan))
    }
    return detail(command.id)
  }
}
