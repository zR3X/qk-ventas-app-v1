import { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'
import { useSidebarStore } from '../stores/sidebarStore'
import { useIsMobile } from '../hooks/useMediaQuery'
import api from '../services/api'
import {
  TrendingUp, Users, Upload, FileText, LogOut, Plus,
  BarChart2, PanelLeftClose, PanelLeftOpen, X, ClipboardCheck, UserCircle,
} from 'lucide-react'

interface NavItem {
  icon: typeof TrendingUp
  label: string
  path: string
  roles: string[]
}

const mainItems: NavItem[] = [
  { icon: TrendingUp, label: 'Precios',    path: '/precios',    roles: ['administrador', 'vendedor', 'actualizador_precio'] },
  { icon: BarChart2,  label: 'Simulación', path: '/simulacion', roles: ['administrador', 'vendedor', 'actualizador_simulacion'] },
]

const adminItems: NavItem[] = [
  { icon: ClipboardCheck, label: 'Revisiones',   path: '/precios/revisiones', roles: ['administrador'] },
  { icon: Upload,         label: 'Archivos SAP', path: '/archivos',  roles: ['administrador', 'vendedor', 'actualizador_precio', 'actualizador_simulacion'] },
  { icon: Users,          label: 'Usuarios',     path: '/usuarios',  roles: ['administrador'] },
  { icon: FileText,       label: 'Auditoría',    path: '/auditoria', roles: ['administrador'] },
]

export default function Sidebar() {
  const navigate   = useNavigate()
  const location   = useLocation()
  const isMobile   = useIsMobile()
  const { usuario, logout, token } = useAuthStore()
  const { collapsed, toggle, mobileOpen, closeMobile } = useSidebarStore()
  const [pendientesCount, setPendientesCount] = useState(0)

  const desktopCollapsed = !isMobile && collapsed
  const rol = usuario?.rol || ''
  const canCreatePrecio = ['vendedor', 'administrador'].includes(rol)
  const isAdmin = rol === 'administrador'

  useEffect(() => {
    closeMobile()
  }, [location.pathname, closeMobile])

  useEffect(() => {
    if (!isMobile) closeMobile()
  }, [isMobile, closeMobile])

  useEffect(() => {
    if (!isMobile || !mobileOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [isMobile, mobileOpen])

  useEffect(() => {
    if (!token || !isAdmin) {
      setPendientesCount(0)
      return
    }
    let cancelled = false
    const load = () => {
      api.get('/tabla-general/pendientes/count')
        .then(res => {
          if (!cancelled) setPendientesCount(res.data?.count ?? 0)
        })
        .catch(() => {
          if (!cancelled) setPendientesCount(0)
        })
    }
    load()
    const onInvalidate = () => load()
    window.addEventListener('pendientes-invalidate', onInvalidate)
    const interval = window.setInterval(load, 60_000)
    return () => {
      cancelled = true
      window.removeEventListener('pendientes-invalidate', onInvalidate)
      window.clearInterval(interval)
    }
  }, [token, isAdmin])

  const handleLogout = () => { logout(); closeMobile(); navigate('/login') }
  const initials = usuario?.nombre.split(' ').slice(0, 2).map(n => n[0]).join('') || 'U'

  const hardRefresh = async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys()
        await Promise.all(keys.map(k => caches.delete(k)))
      }
    } catch { /* ignore */ }
    const url = new URL(window.location.href)
    url.searchParams.set('_r', String(Date.now()))
    window.location.replace(url.toString())
  }

  const go = (path: string) => {
    navigate(path)
    closeMobile()
  }

  const isItemActive = (item: NavItem) => {
    const isRevisiones = item.path === '/precios/revisiones'
    const fromRevisiones =
      (location.state as { from?: string } | null)?.from === 'revisiones'
      || new URLSearchParams(location.search).get('from') === 'revisiones'
    const onPrecioDetalle = /^\/precios\/\d+/.test(location.pathname)
    if (isRevisiones) {
      return location.pathname === '/precios/revisiones' || (onPrecioDetalle && fromRevisiones)
    }
    return location.pathname === item.path ||
      (item.path === '/precios' &&
        location.pathname.startsWith('/precios/') &&
        location.pathname !== '/precios/revisiones' &&
        location.pathname !== '/precios/nuevo' &&
        !(onPrecioDetalle && fromRevisiones) &&
        !location.pathname.startsWith('/precios-referencia'))
  }

  const primaryCta = (() => {
    if (canCreatePrecio) {
      return {
        label: 'Nueva combinación',
        path: '/precios/nuevo',
        title: 'Nueva combinación',
      }
    }
    if (isAdmin && pendientesCount > 0) {
      return {
        label: `Revisiones (${pendientesCount})`,
        path: '/precios/revisiones',
        title: `${pendientesCount} revisiones pendientes`,
      }
    }
    return null
  })()

  const renderItem = (item: NavItem) => {
    const active = isItemActive(item)
    const isRevisiones = item.path === '/precios/revisiones'
    const badge = isRevisiones ? pendientesCount : 0
    const tip = `${item.label}${badge ? ` (${badge})` : ''}`

    return (
      <button
        key={item.path}
        type="button"
        onClick={() => go(item.path)}
        title={desktopCollapsed ? tip : undefined}
        className={`qk-nav-item${active ? ' is-active' : ''}`}
      >
        <span className="qk-nav-icon-wrap">
          <item.icon
            size={16}
            strokeWidth={active ? 2.45 : 2}
            className="qk-nav-icon"
          />
          {badge > 0 && (
            <span className="qk-nav-badge qk-nav-badge--dot">
              {badge > 99 ? '99+' : badge}
            </span>
          )}
        </span>
        <span className="qk-sidebar-fade qk-nav-label">{item.label}</span>
        {badge > 0 && (
          <span className="qk-sidebar-fade qk-nav-badge qk-nav-badge--pill">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </button>
    )
  }

  const visibleMain  = mainItems.filter(i => i.roles.includes(rol))
  const visibleAdmin = adminItems.filter(i => i.roles.includes(rol))

  const panel = (
    <aside
      className={`qk-sidebar${desktopCollapsed ? ' is-collapsed' : ''}${isMobile ? ' is-mobile' : ''}`}
      aria-label="Navegación principal"
    >
      <div className="qk-sidebar-head">
        <button
          type="button"
          onClick={hardRefresh}
          title="Actualizar aplicación (recarga forzada)"
          className="qk-sidebar-brand"
        >
          <img
            src="/logo-kao.png"
            alt="KAO"
            width={80}
            height={22}
            className="qk-sidebar-logo"
          />
          <span className="qk-sidebar-fade qk-sidebar-brand-text">
            <span className="qk-sidebar-brand-title">QUIMI-KAO</span>
            <span className="qk-sidebar-brand-sub">Ventas Precios</span>
          </span>
        </button>

        {isMobile ? (
          <button
            type="button"
            onClick={closeMobile}
            title="Cerrar menú"
            className="qk-sidebar-toggle"
            aria-label="Cerrar menú"
          >
            <X size={16} />
          </button>
        ) : (
          <button
            type="button"
            onClick={toggle}
            title={collapsed ? 'Expandir menú' : 'Colapsar menú'}
            className="qk-sidebar-toggle"
            aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
          >
            {collapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
          </button>
        )}
      </div>

      <nav className="qk-sidebar-nav">
        {visibleMain.map(renderItem)}

        {visibleAdmin.length > 0 && (
          <>
            <div className="qk-sidebar-section">
              <p className="qk-sidebar-fade qk-sidebar-section-label">Administración</p>
              <div className="qk-sidebar-section-rule" aria-hidden />
            </div>
            {visibleAdmin.map(renderItem)}
          </>
        )}
      </nav>

      <div className="qk-sidebar-foot">
        {primaryCta && (
          <button
            type="button"
            onClick={() => go(primaryCta.path)}
            title={desktopCollapsed ? primaryCta.title : undefined}
            className="qk-sidebar-cta"
          >
            <Plus size={18} strokeWidth={2.5} className="qk-sidebar-cta-icon" />
            <span className="qk-sidebar-fade qk-sidebar-cta-label">{primaryCta.label}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => { navigate('/mi-cuenta'); closeMobile() }}
          className={`qk-sidebar-user${location.pathname === '/mi-cuenta' ? ' is-active' : ''}`}
          title={desktopCollapsed ? `${usuario?.nombre ?? ''} · Mi cuenta` : undefined}
        >
          <span className="qk-sidebar-avatar">{initials}</span>
          <span className="qk-sidebar-fade qk-sidebar-user-meta">
            <span className="qk-sidebar-user-name">{usuario?.nombre}</span>
            <span className="qk-sidebar-user-role">{usuario?.rol?.replace(/_/g, ' ')}</span>
          </span>
          <UserCircle size={14} className="qk-sidebar-fade qk-sidebar-user-glyph" />
        </button>

        <button
          type="button"
          onClick={handleLogout}
          title={desktopCollapsed ? 'Cerrar sesión' : undefined}
          className="qk-sidebar-logout"
        >
          <LogOut size={13} />
          <span className="qk-sidebar-fade">Cerrar sesión</span>
        </button>
      </div>
    </aside>
  )

  if (isMobile) {
    return (
      <>
        {mobileOpen && (
          <div
            className="qk-sidebar-backdrop"
            onClick={closeMobile}
            aria-hidden
          />
        )}
        <div
          className={`qk-sidebar-drawer${mobileOpen ? ' is-open' : ''}`}
        >
          {panel}
        </div>
      </>
    )
  }

  return (
    <div className="qk-sidebar-shell">
      {panel}
    </div>
  )
}
