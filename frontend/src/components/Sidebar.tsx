import { useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'
import { LayoutDashboard, TrendingUp, Users, Upload, FileText, LogOut, Package, DollarSign, BarChart2 } from 'lucide-react'

const mainItems = [
  { icon: LayoutDashboard, label: 'Dashboard',        path: '/dashboard',   roles: ['administrador', 'vendedor', 'actualizador_precio', 'actualizador_simulacion'] },
  { icon: TrendingUp,      label: 'Tabla de Precios', path: '/precios',     roles: ['administrador', 'vendedor', 'actualizador_precio', 'actualizador_simulacion'] },
  { icon: BarChart2,       label: 'Simulación',       path: '/simulacion',  roles: ['administrador', 'vendedor', 'actualizador_precio', 'actualizador_simulacion'] },
  { icon: Package,         label: 'Materiales',       path: '/materiales',  roles: ['administrador', 'vendedor'] },
]
const adminItems = [
  { icon: Upload,     label: 'Archivos SAP',    path: '/archivos',     roles: ['administrador', 'actualizador_precio', 'actualizador_simulacion'] },
  { icon: DollarSign, label: 'Tipos de cambio', path: '/tipos-cambio', roles: ['administrador', 'actualizador_simulacion'] },
  { icon: Users,      label: 'Usuarios',        path: '/usuarios',     roles: ['administrador'] },
  { icon: FileText,   label: 'Auditoría',       path: '/auditoria',    roles: ['administrador'] },
]

export default function Sidebar() {
  const navigate   = useNavigate()
  const location   = useLocation()
  const { usuario, logout } = useAuthStore()

  const handleLogout = () => { logout(); navigate('/login') }
  const initials = usuario?.nombre.split(' ').slice(0, 2).map(n => n[0]).join('') || 'U'

  const renderItem = (item: typeof mainItems[0]) => {
    const active =
      location.pathname === item.path ||
      (item.path === '/precios' && location.pathname.startsWith('/precios'))

    return (
      <button
        key={item.path}
        onClick={() => navigate(item.path)}
        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-150 text-left"
        style={{
          background: active ? 'var(--c-sidebar-active)' : 'transparent',
          border: 'none',
          cursor: 'pointer',
        }}
        onMouseEnter={e => {
          if (!active) (e.currentTarget as HTMLButtonElement).style.background = 'var(--c-sidebar-hover)'
        }}
        onMouseLeave={e => {
          if (!active) (e.currentTarget as HTMLButtonElement).style.background = 'transparent'
        }}
      >
        <item.icon
          size={15}
          style={{
            color: active ? 'var(--c-sidebar-icon-active)' : 'var(--c-sidebar-icon)',
            flexShrink: 0,
            transition: 'color 0.15s',
          }}
        />
        <span
          className="text-[13px] font-medium"
          style={{ color: active ? 'var(--c-sidebar-text-active)' : 'var(--c-sidebar-text)', transition: 'color 0.15s' }}
        >
          {item.label}
        </span>
      </button>
    )
  }

  const visibleMain  = mainItems.filter(i => i.roles.includes(usuario?.rol || ''))
  const visibleAdmin = adminItems.filter(i => i.roles.includes(usuario?.rol || ''))

  return (
    <div
      className="flex-shrink-0 flex flex-col"
      style={{ width: 224, background: 'var(--c-sidebar)', borderRight: '1px solid var(--c-sidebar-border)' }}
    >
      {/* Brand */}
      <div className="px-4 py-[18px]" style={{ borderBottom: '1px solid var(--c-sidebar-border)' }}>
        <div className="flex items-center gap-3">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: 'rgba(165,180,252,0.12)', border: '1px solid rgba(165,180,252,0.18)' }}
          >
            <TrendingUp size={15} color="#a5b4fc" />
          </div>
          <div>
            <p
              className="text-[13px] font-bold text-white leading-tight"
              style={{ fontFamily: 'Red Hat Display, sans-serif', letterSpacing: '-0.01em' }}
            >
              Ventas Precios
            </p>
            <p className="text-[10px] mt-0.5" style={{ color: 'rgba(255,255,255,0.3)' }}>KAO Corporation</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto py-4 px-3 flex flex-col gap-0.5">
        {visibleMain.map(renderItem)}

        {visibleAdmin.length > 0 && (
          <>
            <div className="mt-5 mb-2 px-1">
              <p
                className="text-[10px] font-bold uppercase tracking-widest"
                style={{ color: 'var(--c-sidebar-section)' }}
              >
                Administración
              </p>
            </div>
            {visibleAdmin.map(renderItem)}
          </>
        )}
      </div>

      {/* User + Logout */}
      <div className="px-3 py-3" style={{ borderTop: '1px solid var(--c-sidebar-border)' }}>
        <div
          className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg mb-1"
          style={{ background: 'var(--c-sidebar-user-bg)' }}
        >
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center text-white flex-shrink-0"
            style={{
              background: 'linear-gradient(135deg, #4f46e5 0%, #818cf8 100%)',
              fontSize: 10,
              fontWeight: 700,
            }}
          >
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[12px] font-semibold text-white truncate">{usuario?.nombre}</p>
            <p className="text-[10px] capitalize truncate" style={{ color: 'rgba(255,255,255,0.35)', marginTop: 1 }}>
              {usuario?.rol?.replace(/_/g, ' ')}
            </p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg transition-all duration-150"
          style={{ color: 'var(--c-sidebar-text)', background: 'transparent', border: 'none', cursor: 'pointer' }}
          onMouseEnter={e => {
            ;(e.currentTarget as HTMLButtonElement).style.color = '#fca5a5'
            ;(e.currentTarget as HTMLButtonElement).style.background = 'rgba(252,165,165,0.08)'
          }}
          onMouseLeave={e => {
            ;(e.currentTarget as HTMLButtonElement).style.color = 'var(--c-sidebar-text)'
            ;(e.currentTarget as HTMLButtonElement).style.background = 'transparent'
          }}
        >
          <LogOut size={13} />
          <span className="text-[12px] font-medium">Cerrar sesión</span>
        </button>
      </div>
    </div>
  )
}
