import { createContext, useContext } from 'react'
import type { Session, UserProfile } from '@/types/api'

export interface AuthContextValue {
  session: Session | null
  user: UserProfile | null
  signIn: (session: Session, remember: boolean) => void
  signOut: () => Promise<void>
  updateUser: (user: UserProfile) => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
