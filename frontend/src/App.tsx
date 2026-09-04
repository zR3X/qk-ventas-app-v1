import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/auth/Login'
import TablaPrecios from './pages/precios/TablaPrecios'
import NuevaCombinacion from './pages/precios/NuevaCombinacion'
import DetallePrecio from './pages/precios/DetallePrecio'
import MovimientosPrecios from './pages/precios/MovimientosPrecios'
import RevisionesPendientes from './pages/precios/RevisionesPendientes'
import Usuarios from './pages/usuarios/Usuarios'
import MiCuenta from './pages/cuenta/MiCuenta'
import Archivos from './pages/archivos/Archivos'
import Materiales from './pages/materiales/Materiales'
import Auditoria from './pages/auditoria/Auditoria'
import ProtectedRoute from './components/ProtectedRoute'
import TablaSimulacion from './pages/simulacion/TablaSimulacion'
import { useAuthStore } from './stores/authStore'

const ROLES_PRECIOS = ['administrador', 'vendedor', 'actualizador_precio'] as const

function HomeRedirect() {
  const rol = useAuthStore(s => s.usuario?.rol)
  if (rol === 'actualizador_simulacion') return <Navigate to="/simulacion" replace />
  return <Navigate to="/precios" replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/dashboard" element={<Navigate to="/precios" replace />} />
        <Route path="/precios" element={<ProtectedRoute roles={[...ROLES_PRECIOS]}><TablaPrecios /></ProtectedRoute>} />
        <Route path="/precios/nuevo" element={<ProtectedRoute roles={['vendedor', 'administrador']}><NuevaCombinacion /></ProtectedRoute>} />
        <Route path="/precios/movimientos" element={<ProtectedRoute roles={[...ROLES_PRECIOS]}><MovimientosPrecios /></ProtectedRoute>} />
        <Route path="/precios/revisiones" element={<ProtectedRoute roles={['administrador']}><RevisionesPendientes /></ProtectedRoute>} />
        <Route path="/cruce-vendedor" element={<Navigate to="/precios" replace />} />
        <Route path="/precios/:id" element={<ProtectedRoute roles={[...ROLES_PRECIOS]}><DetallePrecio /></ProtectedRoute>} />
        <Route path="/precios-referencia" element={<Navigate to="/archivos" replace />} />
        <Route path="/business-field" element={<Navigate to="/archivos?vista=ysd499" replace />} />
        <Route path="/mi-cuenta" element={<ProtectedRoute><MiCuenta /></ProtectedRoute>} />
        <Route path="/usuarios" element={<ProtectedRoute roles={['administrador']}><Usuarios /></ProtectedRoute>} />
        <Route path="/archivos" element={<ProtectedRoute roles={['administrador', 'vendedor', 'actualizador_precio', 'actualizador_simulacion']}><Archivos /></ProtectedRoute>} />
        <Route path="/materiales" element={<ProtectedRoute roles={['administrador', 'vendedor']}><Materiales /></ProtectedRoute>} />
        <Route path="/simulacion" element={<ProtectedRoute roles={['administrador', 'vendedor', 'actualizador_simulacion']}><TablaSimulacion /></ProtectedRoute>} />
        <Route path="/auditoria" element={<ProtectedRoute roles={['administrador']}><Auditoria /></ProtectedRoute>} />
        <Route path="/tipos-cambio" element={<Navigate to="/precios" replace />} />
        <Route path="/" element={<ProtectedRoute><HomeRedirect /></ProtectedRoute>} />
        <Route path="*" element={<ProtectedRoute><HomeRedirect /></ProtectedRoute>} />
      </Routes>
    </BrowserRouter>
  )
}
