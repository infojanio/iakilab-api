import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import type { User, Role } from '../types/report'
import { authService } from '../services/auth'
import { ApiError, SECURE_API_ENABLED, setAccessToken, setSessionRenewal } from '../services/api'

type SessionProblem = { message: string; retryAt?: number }
const AuthContext = createContext<{
 user: User | null; isAuthenticated: boolean; isLoading: boolean; sessionProblem?: SessionProblem
 signIn: (email: string, password: string, laboratoryId?: string) => Promise<void>; signOut: () => Promise<void>; refreshSession: () => Promise<void>
} | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
 const [user, setUser] = useState<User | null>(null)
 const activeUser = useRef<User | null>(null)
 const updateUser = useCallback((next: User | null) => {
  activeUser.current = next
  setUser(next)
 }, [])
 const [isLoading, setLoading] = useState(SECURE_API_ENABLED)
 const [sessionProblem, setSessionProblem] = useState<SessionProblem>()

 const renew = useCallback(async () => {
  try {
   updateUser(await authService.refresh(activeUser.current ?? undefined))
   setSessionProblem(undefined)
  } catch (error) {
   if (error instanceof ApiError && [401, 403].includes(error.status)) {
    setAccessToken(null)
    updateUser(null)
    setSessionProblem(undefined)
   } else {
    const limited = error instanceof ApiError && error.status === 429
    setSessionProblem({
     message: limited ? 'A renovação da sessão está temporariamente limitada.' : 'Não foi possível renovar a sessão agora.',
     retryAt: limited ? error.retryAt ?? Date.now() + 10000 : undefined,
    })
   }
   throw error
  }
 }, [updateUser])

 const refreshSession = useCallback(async () => {
  setLoading(true)
  try { await renew() } catch { /* The session state already describes the failure. */ }
  finally { setLoading(false) }
 }, [renew])

 useEffect(() => {
  setSessionRenewal(renew)
  if (SECURE_API_ENABLED) void refreshSession()
  const reset = () => { updateUser(null); setSessionProblem(undefined); setAccessToken(null) }
  window.addEventListener('iakilab:unauthorized', reset)
  return () => {
   setSessionRenewal(undefined)
   window.removeEventListener('iakilab:unauthorized', reset)
  }
 }, [renew, refreshSession, updateUser])

 async function signIn(email: string, password: string, laboratoryId?: string) {
  setLoading(true)
  try { updateUser(await authService.login(email, password, laboratoryId)); setSessionProblem(undefined) }
  finally { setLoading(false) }
 }

 async function signOut() {
  try { await authService.logout() }
  finally { updateUser(null); setSessionProblem(undefined) }
 }

 return <AuthContext.Provider value={{ user, isAuthenticated: !!user, isLoading, sessionProblem, signIn, signOut, refreshSession }}>
  {children}
 </AuthContext.Provider>
}

export function useAuth() {
 const auth = useContext(AuthContext)
 if (!auth) throw Error('AuthProvider ausente')
 return auth
}

function SessionRecovery({ problem, retry }: { problem: SessionProblem; retry: () => Promise<void> }) {
 const [waiting, setWaiting] = useState(() => Boolean(problem.retryAt && problem.retryAt > Date.now()))
 useEffect(() => {
  if (!problem.retryAt || !waiting) return
  const timer = window.setTimeout(() => {
   setWaiting(false)
   void retry()
  }, Math.max(0, problem.retryAt - Date.now()))
  return () => window.clearTimeout(timer)
 }, [problem.retryAt, retry, waiting])
 return <main className="skeleton-page">
  <p role="status">{problem.message} {waiting && 'Vamos tentar novamente em instantes.'}</p>
  <button className="button" disabled={waiting} onClick={() => void retry()}>Tentar novamente</button>
 </main>
}

export function PrivateRoute({ roles }: { roles: Role[] }) {
 const { user, isLoading, sessionProblem, refreshSession } = useAuth()
 const { pathname, search, hash } = useLocation()
 if (isLoading) return <div className="skeleton-page" role="status">Validando sessão…</div>
 if (!user && sessionProblem)
  return <SessionRecovery key={sessionProblem.retryAt ?? 'connection'} problem={sessionProblem} retry={refreshSession}/>
 if (!user) return <Navigate to="/login" replace state={{ returnTo: pathname + search + hash }}/>
 if (!roles.includes(user.role)) return <Navigate to="/app" replace/>
 return <Outlet/>
}
