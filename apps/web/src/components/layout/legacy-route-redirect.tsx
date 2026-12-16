import { Navigate, useLocation } from 'react-router-dom'

export function LegacyRouteRedirect({ to }: Readonly<{ to: string }>) {
  const { search, hash, state } = useLocation()

  return <Navigate to={{ pathname: to, search, hash }} replace state={state} />
}
