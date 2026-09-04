import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { Menu } from 'lucide-react'
import Sidebar from './Sidebar'
import Navbar from './Navbar'
import { useSearchStore } from '../stores/searchStore'
import { usePreciosFilterStore } from '../stores/preciosFilterStore'
import { useSimulacionFilterStore } from '../stores/simulacionFilterStore'
import { useSidebarStore } from '../stores/sidebarStore'

interface LayoutProps {
  children: React.ReactNode
  actions?: React.ReactNode
  hideNavbar?: boolean
  toolbar?: React.ReactNode
  fillHeight?: boolean
}

export default function Layout({ children, actions, hideNavbar, toolbar, fillHeight }: LayoutProps) {
  const location = useLocation()
  const toggleMobile = useSidebarStore(s => s.toggleMobile)

  useEffect(() => {
    const path = location.pathname
    useSearchStore.getState().clear()
    // Solo limpiar filtros de páginas que se abandonan; limpiar la destino
    // fuerza un re-fetch (chips [] nuevo) al entrar.
    if (!path.startsWith('/precios')) {
      usePreciosFilterStore.getState().clearAll()
    }
    if (!path.startsWith('/simulacion')) {
      useSimulacionFilterStore.getState().clearAll()
    }
  }, [location.pathname])

  const menuBtn = (
    <button
      type="button"
      onClick={toggleMobile}
      className="md:hidden w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
      style={{
        background: 'var(--c-surface-2)',
        border: '1px solid var(--c-border)',
        color: 'var(--c-text-2)',
        cursor: 'pointer',
      }}
      aria-label="Abrir menú"
    >
      <Menu size={18} />
    </button>
  )

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--c-bg)' }}>
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {!hideNavbar && (
          <div className="flex items-center gap-2">
            <div className="pl-3 md:hidden flex-shrink-0">{menuBtn}</div>
            <div className="flex-1 min-w-0"><Navbar /></div>
          </div>
        )}

        {toolbar && (
          <div
            className="flex-shrink-0"
            style={{
              borderBottom: '1px solid var(--c-border)',
              background: 'var(--c-surface)',
            }}
          >
            <div className="flex items-start gap-2 px-3 md:px-0 py-0">
              <div className="pt-2.5 md:hidden flex-shrink-0">{menuBtn}</div>
              <div className="flex-1 min-w-0 toolbar-mobile">{toolbar}</div>
            </div>
          </div>
        )}

        {actions && !toolbar && (
          <div
            className="flex items-center gap-2 px-3 md:px-6 py-2.5 flex-shrink-0"
            style={{
              borderBottom: '1px solid var(--c-border)',
              background: 'var(--c-surface)',
            }}
          >
            {menuBtn}
            <div className="flex items-center gap-2 ml-auto flex-wrap justify-end">{actions}</div>
          </div>
        )}

        {hideNavbar && !toolbar && !actions && (
          <div
            className="md:hidden flex items-center gap-2 px-3 py-2 flex-shrink-0"
            style={{ borderBottom: '1px solid var(--c-border)', background: 'var(--c-surface)' }}
          >
            {menuBtn}
            <span
              className="text-[14px] font-bold"
              style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)' }}
            >
              Ventas Precios
            </span>
          </div>
        )}

        <div
          className={
            fillHeight
              ? 'flex-1 min-h-0 overflow-hidden flex flex-col overscroll-contain'
              : 'flex-1 overflow-y-auto overscroll-contain'
          }
        >
          <div
            className={
              fillHeight
                ? 'p-3 sm:p-4 md:p-6 page-enter flex-1 min-h-0 flex flex-col'
                : 'p-3 sm:p-4 md:p-6 page-enter'
            }
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
