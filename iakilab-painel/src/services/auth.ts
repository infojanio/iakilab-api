import { API_URL, ApiError, request, setAccessToken } from './api'
import type { User } from '../types/report'

let refreshInProgress: Promise<User> | undefined
let refreshLimitedUntil = 0

// The HttpOnly cookie is shared across tabs and rotates on every refresh.
function withSessionCookie<T>(operation: () => Promise<T>): Promise<T> {
  return globalThis.navigator?.locks?.request('iakilab:session:' + API_URL, operation) ?? operation()
}

async function refreshSession(expected?: User) {
  if (refreshLimitedUntil > Date.now())
    throw new ApiError('Aguarde para renovar a sessão.', 429, refreshLimitedUntil)
  try {
    return await loadSession('/sessions/refresh', undefined, expected)
  } catch (error) {
    if (error instanceof ApiError && error.status === 429)
      refreshLimitedUntil = Math.max(error.retryAt ?? Date.now() + 10000, Date.now() + 1000)
    throw error
  }
}

async function loadSession(path: string, body?: string, expected?: User): Promise<User> {
  const session = await request<{ accessToken: string }>(path, { method: 'POST', body })
  if (!session.accessToken) throw new Error('Token ausente.')
  const user = await request<User>('/users/me', {}, { sessionToken: session.accessToken })
  if (!user?.id || !['SUPER_ADMIN', 'ADMIN', 'ANALISTA'].includes(user.role) || (user.role !== 'SUPER_ADMIN' && !user.laboratoryId)) {
    throw new ApiError('Sessão inválida ou sem laboratório autorizado.', 403)
  }
  if (expected && (expected.id !== user.id || expected.laboratoryId !== user.laboratoryId || expected.role !== user.role)) {
    throw new ApiError('A conta ou o laboratório da sessão mudou. Entre novamente.', 401)
  }
  setAccessToken(session.accessToken, path === '/sessions')
  return user
}

export const authService = {
  login(email: string, password: string, laboratoryId?: string) {
    return withSessionCookie(async () => {
      const user = await loadSession('/sessions', JSON.stringify({ email, password, laboratoryId }))
      refreshLimitedUntil = 0
      return user
    })
  },
  refresh(expected?: User) {
    // StrictMode may mount effects twice. A refresh cookie can only be used once.
    refreshInProgress ??= withSessionCookie(() => refreshSession(expected)).finally(() => { refreshInProgress = undefined })
    return refreshInProgress
  },
  async logout() {
    try { await withSessionCookie(() => request('/sessions/logout', { method: 'POST' })) }
    finally { setAccessToken(null) }
  },
  recover(email: string) {
    return request('/password/forgot', { method: 'POST', body: JSON.stringify({ email }) })
  },
}
