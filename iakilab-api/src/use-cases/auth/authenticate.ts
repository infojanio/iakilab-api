import { randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import type { AuthRepository } from '../../repositories/prisma/Iprisma/auth-repository.js'
import { AppError, forbidden, type Session } from '../../domain.js'
import { token, digest } from '../../lib/crypto.js'

const { compare } = bcrypt

import type { AuthService } from './auth-service.js'

export class LaboratorySelectionRequired extends AppError {
  constructor(readonly laboratories: { id: string; name: string }[]) {
    super(409, 'LABORATORY_SELECTION_REQUIRED')
  }
}

export class AuthenticateUseCase {
  constructor(
    private auth: AuthService,
    private repo: Pick<
      AuthRepository,
      'findUserByEmail' | 'memberships' | 'laboratory' | 'createSession'
    >,
    private dummyHash: string,
  ) {}

  async execute(email: string, password: string, laboratoryId?: string) {
    const user = await this.repo.findUserByEmail(email)
    const valid = await compare(password, user?.passwordHash ?? this.dummyHash)
    if (!user?.active || !valid) throw new AppError(401, 'INVALID_CREDENTIALS')
    const memberships = (await this.repo.memberships(user.id)).filter(
      (m) => m.active && m.laboratory.active,
    )
    let selected = laboratoryId ?? null
    if (user.globalRole !== 'SUPER_ADMIN') {
      if (!selected) {
        if (memberships.length === 0) throw forbidden()
        if (memberships.length > 1) {
          throw new LaboratorySelectionRequired(memberships.map((membership) => ({
            id: membership.laboratoryId, name: membership.laboratory.name,
          })))
        }
        selected = memberships[0].laboratoryId
      }
      if (!memberships.some((m) => m.laboratoryId === selected)) throw forbidden()
    } else if (selected && !(await this.repo.laboratory(selected))?.active) throw forbidden()
    const refreshToken = token()
    const session: Session = {
      id: randomUUID(),
      userId: user.id,
      laboratoryId: selected,
      currentRefreshHash: digest(refreshToken),
      expiresAt: new Date(Date.now() + 7 * 86400000),
      revokedAt: null,
    }
    await this.repo.createSession(session)
    return { actor: await this.auth.actor(session.id), refreshToken }
  }
}
