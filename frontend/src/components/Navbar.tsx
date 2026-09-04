import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useSearchStore } from '../stores/searchStore'
import { usePreciosFilterStore } from '../stores/preciosFilterStore'
import { useSimulacionFilterStore } from '../stores/simulacionFilterStore'
import ThemeToggle from './ThemeToggle'
import { Search, X } from 'lucide-react'

// ── Precios search (texto libre; filtros van en columnas) ────────────────────

export function PreciosSmartSearch() {
  const { text, setText, clearAll } = usePreciosFilterStore()
  const [focused, setFocused] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const borderColor = focused ? 'var(--c-accent)' : 'var(--c-border)'
  const boxShadow = focused ? '0 0 0 3px rgba(0,174,142,0.1)' : 'none'

  return (
    <div className="relative w-full" style={{ maxWidth: 'min(600px, 100%)' }}>
      <div
        className="flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-lg cursor-text"
        style={{
          background: 'var(--c-surface-2)',
          border: `1px solid ${borderColor}`,
          boxShadow,
          transition: 'border-color 0.15s, box-shadow 0.15s',
          padding: '4px 10px',
        }}
        onClick={() => inputRef.current?.focus()}
      >
        <Search size={13} className="flex-shrink-0 mr-0.5" style={{ color: 'var(--c-text-3)' }} />
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="Buscar…"
          style={{
            flex: 1,
            minWidth: 100,
            background: 'none',
            border: 'none',
            outline: 'none',
            fontSize: 13,
            color: 'var(--c-text-1)',
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        {text && (
          <button
            type="button"
            onClick={e => { e.stopPropagation(); clearAll() }}
            style={{
              color: 'var(--c-text-3)',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: 0,
              display: 'flex',
              flexShrink: 0,
            }}
            aria-label="Limpiar búsqueda"
          >
            <X size={12} />
          </button>
        )}
      </div>
    </div>
  )
}

// ── Simulacion search (texto libre; tendencia vía tarjetas) ───────────────────

export function SimulacionSmartSearch() {
  const { text, setText } = useSimulacionFilterStore()
  const [focused, setFocused] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const borderColor = focused ? 'var(--c-accent)' : 'var(--c-border)'
  const boxShadow = focused ? '0 0 0 3px rgba(0,174,142,0.1)' : 'none'

  return (
    <div className="relative w-full" style={{ maxWidth: 'min(600px, 100%)' }}>
      <div
        className="flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-lg cursor-text"
        style={{
          background: 'var(--c-surface-2)',
          border: `1px solid ${borderColor}`,
          boxShadow,
          transition: 'border-color 0.15s, box-shadow 0.15s',
          padding: '4px 10px',
        }}
        onClick={() => inputRef.current?.focus()}
      >
        <Search size={13} className="flex-shrink-0 mr-0.5" style={{ color: 'var(--c-text-3)' }} />
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="Buscar material, planta, código SAP…"
          style={{
            flex: 1,
            minWidth: 100,
            background: 'none',
            border: 'none',
            outline: 'none',
            fontSize: 13,
            color: 'var(--c-text-1)',
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        {text && (
          <button
            type="button"
            onClick={e => { e.stopPropagation(); setText('') }}
            style={{
              color: 'var(--c-text-3)',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: 0,
              display: 'flex',
              flexShrink: 0,
            }}
            aria-label="Limpiar búsqueda"
          >
            <X size={12} />
          </button>
        )}
      </div>
    </div>
  )
}

// ── Route labels ─────────────────────────────────────────────────────────────

const routeLabels: Record<string, string> = {
  '/precios':             'Precios',
  '/precios/nuevo':       'Nueva Combinación',
  '/cruce-vendedor':      'Cruce vendedor',
  '/precios-referencia':  'Precios de referencia',
  '/business-field':      'Business Field',
  '/archivos':            'Archivos SAP',
  '/materiales':          'Materiales',
  '/simulacion':          'Simulación',
  '/usuarios':            'Usuarios',
  '/auditoria':           'Auditoría',
  '/mi-cuenta':           'Mi cuenta',
}

// ── Navbar ───────────────────────────────────────────────────────────────────

export default function Navbar() {
  const { query, setQuery, clear } = useSearchStore()
  const location = useLocation()

  const isDetalle = location.pathname.startsWith('/precios/') && location.pathname !== '/precios/nuevo'
  const pageLabel = isDetalle
    ? 'Detalle de Precio'
    : (routeLabels[location.pathname] ?? '')

  useEffect(() => {
    clear()
  }, [location.pathname])

  return (
    <div
      className="flex items-center gap-2 sm:gap-3 px-3 sm:px-5 flex-shrink-0 min-w-0"
      style={{ height: 54, borderBottom: '1px solid var(--c-border)', background: 'var(--c-surface)' }}
    >
      {pageLabel && (
        <div className="flex-shrink-0 min-w-0 max-w-[40%] sm:max-w-none">
          <span className="text-[13px] font-semibold truncate block"
            style={{ color: 'var(--c-text-2)', fontFamily: 'Red Hat Display, sans-serif' }}>
            {pageLabel}
          </span>
        </div>
      )}

      <div className="flex-1 flex justify-center min-w-0">
        <div className="relative w-full max-w-xs">
          <Search size={13}
            className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--c-text-3)' }} />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Buscar…"
            className="w-full text-[13px] transition-all"
            style={{
              background: 'var(--c-surface-2)', border: '1px solid var(--c-border)',
              borderRadius: 8, padding: '6px 30px 6px 30px', color: 'var(--c-text-1)', outline: 'none',
            }}
            onFocus={e => {
              ;(e.target as HTMLInputElement).style.borderColor = 'var(--c-accent)'
              ;(e.target as HTMLInputElement).style.boxShadow  = '0 0 0 3px rgba(0,174,142,0.1)'
            }}
            onBlur={e => {
              ;(e.target as HTMLInputElement).style.borderColor = 'var(--c-border)'
              ;(e.target as HTMLInputElement).style.boxShadow  = 'none'
            }}
          />
          {query && (
            <button onClick={clear}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 transition-colors"
              style={{ color: 'var(--c-text-3)' }}
              onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-1)'}
              onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-3)'}>
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center flex-shrink-0">
        <ThemeToggle />
      </div>
    </div>
  )
}
