import { Navigate } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'

interface Props {
  children: React.ReactNode
  roles?: string[]
}

function homeForRole(rol?: string) {
  if (rol === 'actualizador_simulacion') return '/simulacion'
  return '/precios'
}

export default function ProtectedRoute({ children, roles }: Props) {
  const { token, usuario } = useAuthStore()

  if (!token) return <Navigate to="/login" replace />
  if (roles && usuario && !roles.includes(usuario.rol)) {
    return <Navigate to={homeForRole(usuario.rol)} replace />
  }

  return <>{children}</>
}
