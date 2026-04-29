import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/auth/Login'
import Dashboard from './pages/dashboard/Dashboard'
import TablaPrecios from './pages/precios/TablaPrecios'
import NuevaCombinacion from './pages/precios/NuevaCombinacion'
import DetallePrecio from './pages/precios/DetallePrecio'
import Usuarios from './pages/usuarios/Usuarios'
import Archivos from './pages/archivos/Archivos'
import Materiales from './pages/materiales/Materiales'
import Auditoria from './pages/auditoria/Auditoria'
import ProtectedRoute from './components/ProtectedRoute'
import TiposCambio from './pages/tipos_cambio/TiposCambio'
import TablaSimulacion from './pages/simulacion/TablaSimulacion'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/precios" element={<ProtectedRoute><TablaPrecios /></ProtectedRoute>} />
        <Route path="/precios/nuevo" element={<ProtectedRoute roles={['vendedor', 'administrador']}><NuevaCombinacion /></ProtectedRoute>} />
        <Route path="/precios/:id" element={<ProtectedRoute><DetallePrecio /></ProtectedRoute>} />
        <Route path="/usuarios" element={<ProtectedRoute roles={['administrador']}><Usuarios /></ProtectedRoute>} />
        <Route path="/archivos" element={<ProtectedRoute roles={['administrador', 'actualizador_precio', 'actualizador_simulacion']}><Archivos /></ProtectedRoute>} />
        <Route path="/materiales" element={<ProtectedRoute><Materiales /></ProtectedRoute>} />
        <Route path="/simulacion" element={<ProtectedRoute><TablaSimulacion /></ProtectedRoute>} />
        <Route path="/auditoria" element={<ProtectedRoute roles={['administrador']}><Auditoria /></ProtectedRoute>} />
        <Route path="/tipos-cambio" element={<ProtectedRoute roles={['administrador', 'actualizador_simulacion']}><TiposCambio /></ProtectedRoute>} />
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
        
      </Routes>
    </BrowserRouter>
  )
}