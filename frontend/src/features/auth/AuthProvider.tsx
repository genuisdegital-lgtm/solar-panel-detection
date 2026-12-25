import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from '@/services/api'
import { UNAUTHORIZED_EVENT } from '@/services/api/http-client'
import { clearSession, loadSession, saveSession } from '@/lib/session-storage'
import type { Session, UserProfile } from '@/types/api'
import { AuthContext, type AuthContextValue } from './auth-context'

/** Holds the signed-in session. Authentication itself is done by the backend (mocked by default). */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session | null>(loadSession)
  const [remember, setRemember] = useState(true)

  useEffect(() => {
    const onUnauthorized = () => {
      setSession(null)
      queryClient.clear()
    }
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
  }, [queryClient])

  const signIn = useCallback((next: Session, rememberMe: boolean) => {
    saveSession(next, rememberMe)
    setRemember(rememberMe)
    setSession(next)
  }, [])

  const signOut = useCallback(async () => {
    try {
      await api.auth.logout()
    } finally {
      clearSession()
      setSession(null)
      queryClient.clear()
    }
  }, [queryClient])

  const updateUser = useCallback(
    (user: UserProfile) => {
      setSession((current) => {
        if (!current) return current
        const next = { ...current, user }
        saveSession(next, remember)
        return next
      })
    },
    [remember],
  )

  const value = useMemo<AuthContextValue>(
    () => ({ session, user: session?.user ?? null, signIn, signOut, updateUser }),
    [session, signIn, signOut, updateUser],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
