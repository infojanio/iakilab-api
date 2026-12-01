import type { AuthService } from '../auth/auth-service.js'
import type {
  DraftData,
  ReportDraftsRepository,
} from '../../repositories/prisma/Iprisma/report-drafts-repository.js'
import { type Scope } from '../laboratory/scope.js'

export class CreateDraftUseCase {
  constructor(
    private auth: AuthService,
    private repository: Pick<ReportDraftsRepository, 'createDraft'>,
  ) {}

  async execute(scope: Scope, draft: DraftData) {
    return this.repository.createDraft(
      await this.auth.tenant(scope.actor, scope.laboratoryId),
      scope.actor.user.id,
      draft,
    )
  }
}
