import type { Session } from '@/types/api'

const KEY = 'solar-ai.session'

/** Session persistence. "Remember me" uses localStorage; otherwise sessionStorage (cleared with the tab). */
export function loadSession(): Session | null {
  try {
    const raw = window.localStorage.getItem(KEY) ?? window.sessionStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

export function saveSession(session: Session, remember: boolean): void {
  clearSession()
  const storage = remember ? window.localStorage : window.sessionStorage
  storage.setItem(KEY, JSON.stringify(session))
}

export function clearSession(): void {
  window.localStorage.removeItem(KEY)
  window.sessionStorage.removeItem(KEY)
}
