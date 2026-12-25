import { Navigate, Outlet, useLocation } from 'react-router'
import { paths } from '@/app/routes'
import { useAuth } from './auth-context'

/** Sends signed-out users to the login screen and brings them back afterwards. */
export function RequireAuth() {
  const { session } = useAuth()
  const location = useLocation()
  if (!session) return <Navigate to={paths.login} replace state={{ from: location.pathname + location.search }} />
  return <Outlet />
}

/** Auth screens: signed-in users go straight to the dashboard. */
export function GuestOnly() {
  const { session } = useAuth()
  if (session) return <Navigate to={paths.dashboard} replace />
  return <Outlet />
}
