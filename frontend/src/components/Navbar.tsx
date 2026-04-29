import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'
import { useThemeStore } from '../stores/themeStore'
import { useSearchStore } from '../stores/searchStore'
import { usePreciosFilterStore } from '../stores/preciosFilterStore'
import type { FilterField } from '../stores/preciosFilterStore'
import { useSimulacionFilterStore } from '../stores/simulacionFilterStore'
import type { SimFilterField } from '../stores/simulacionFilterStore'
import {
  Sun, Moon, Search, X,
  Building2, User, Package, Factory, Tag, Calendar, ChevronLeft, Plus,
  TrendingUp, Hash, DollarSign,
} from 'lucide-react'

// ── Precios smart search ─────────────────────────────────────────────────────

const STATUS_CONFIG: Record<string, { label: string; bg: string; color: string }> = {
  borrador:  { label: 'Borrador',  bg: 'var(--chip-borrador-bg)',  color: 'var(--chip-borrador-fg)'  },
  pendiente: { label: 'Pendiente', bg: 'var(--chip-pendiente-bg)', color: 'var(--chip-pendiente-fg)' },
  aprobado:  { label: 'Aprobado',  bg: 'var(--chip-aprobado-bg)',  color: 'var(--chip-aprobado-fg)'  },
  publicado: { label: 'Publicado', bg: 'var(--chip-publicado-bg)', color: 'var(--chip-publicado-fg)' },
}
const STATUS_OPTIONS = [
  { value: 'borrador',  label: 'Borrador'  },
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'aprobado',  label: 'Aprobado'  },
  { value: 'publicado', label: 'Publicado' },
]

const PRECIOS_CATEGORIES = [
  { field: 'cliente',    label: 'Cliente',   icon: Building2, type: 'autocomplete' as const },
  { field: 'vendedor',   label: 'Vendedor',  icon: User,      type: 'autocomplete' as const },
  { field: 'material',   label: 'Material',  icon: Package,   type: 'autocomplete' as const },
  { field: 'planta',     label: 'Planta',    icon: Factory,   type: 'autocomplete' as const },
  { field: 'status',     label: 'Estado',    icon: Tag,       type: 'select' as const },
  { field: 'fechaDesde', label: 'Desde',     icon: Calendar,  type: 'date' as const },
  { field: 'fechaHasta', label: 'Hasta',     icon: Calendar,  type: 'date' as const },
]

const PRECIOS_FIELD_LABELS: Record<FilterField, string> = {
  cliente: 'Cliente', vendedor: 'Vendedor', material: 'Material',
  planta: 'Planta', status: 'Estado', fechaDesde: 'Desde', fechaHasta: 'Hasta',
}

function PreciosSmartSearch() {
  const { chips, text, options, setText, upsertChip, removeChip, clearAll } = usePreciosFilterStore()
  const [open, setOpen]           = useState(false)
  const [activeCat, setActiveCat] = useState<typeof PRECIOS_CATEGORIES[number] | null>(null)
  const [catInput, setCatInput]   = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const textInputRef = useRef<HTMLInputElement>(null)
  const catInputRef  = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false); setActiveCat(null); setCatInput('')
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  useEffect(() => {
    if (activeCat && catInputRef.current) catInputRef.current.focus()
  }, [activeCat])

  const applyChip = (field: FilterField, value: string, display?: string) => {
    upsertChip({ field, label: PRECIOS_FIELD_LABELS[field], value, display: display || value })
    setActiveCat(null); setCatInput(''); setOpen(false)
  }

  const availableCats = PRECIOS_CATEGORIES.filter(c => !chips.some(ch => ch.field === c.field))
  const catOptions = activeCat?.type === 'autocomplete'
    ? (options[activeCat.field as FilterField] || []).filter(o => o.toLowerCase().includes(catInput.toLowerCase()))
    : []

  return (
    <SmartSearchBase
      containerRef={containerRef} textInputRef={textInputRef} catInputRef={catInputRef}
      open={open} setOpen={setOpen}
      activeCat={activeCat} setActiveCat={setActiveCat}
      catInput={catInput} setCatInput={setCatInput}
      chips={chips.map(c => ({ field: c.field, label: c.label, display: c.display }))}
      text={text} setText={setText}
      onRemoveChip={f => removeChip(f as FilterField)}
      onClearAll={clearAll}
      availableCats={availableCats}
      catOptions={catOptions}
      placeholder="Buscar o añadir filtro…"
      onApply={(field, value, display) => applyChip(field as FilterField, value, display)}
      extraContent={
        activeCat?.type === 'select' ? (
          <div className="flex flex-col gap-0.5">
            {STATUS_OPTIONS.map(opt => (
              <button key={opt.value} type="button"
                onClick={() => applyChip(activeCat.field as FilterField, opt.value, opt.label)}
                className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-left"
                style={{ background: 'none', border: 'none', cursor: 'pointer', transition: 'background 0.1s' }}
                onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.background = 'var(--c-surface-2)'}
                onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.background = 'none'}>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide"
                  style={{ background: STATUS_CONFIG[opt.value]?.bg, color: STATUS_CONFIG[opt.value]?.color }}>
                  {opt.label}
                </span>
              </button>
            ))}
          </div>
        ) : null
      }
    />
  )
}

// ── Simulacion smart search ──────────────────────────────────────────────────

const TENDENCIA_OPTIONS = [
  { value: 'sube',      label: '↑ Precio subió',     color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
  { value: 'baja',      label: '↓ Precio bajó',      color: '#22c55e', bg: 'rgba(34,197,94,0.1)' },
  { value: 'igual',     label: '= Sin cambio',        color: 'var(--c-text-3)', bg: 'rgba(148,163,184,0.12)' },
  { value: 'sin_datos', label: '— Sin comparativa',  color: 'var(--c-text-3)', bg: 'rgba(148,163,184,0.08)' },
]

const SIM_CATEGORIES = [
  { field: 'planta',         label: 'Planta',        icon: Factory,    type: 'autocomplete' as const },
  { field: 'tendencia',      label: 'Tendencia',     icon: TrendingUp, type: 'select' as const },
  { field: 'materialCodigo', label: 'Código SAP',    icon: Hash,       type: 'text' as const },
  { field: 'materialNombre', label: 'Nombre material', icon: Package,  type: 'text' as const },
  { field: 'costoMin',       label: 'Costo mín.',    icon: DollarSign, type: 'number' as const },
  { field: 'costoMax',       label: 'Costo máx.',    icon: DollarSign, type: 'number' as const },
]

const SIM_FIELD_LABELS: Record<SimFilterField, string> = {
  planta: 'Planta', tendencia: 'Tendencia',
  materialCodigo: 'Código', materialNombre: 'Material',
  costoMin: 'Costo ≥', costoMax: 'Costo ≤',
}

function SimulacionSmartSearch() {
  const { chips, options, upsertChip, removeChip, clearAll } = useSimulacionFilterStore()
  const [open, setOpen]           = useState(false)
  const [activeCat, setActiveCat] = useState<typeof SIM_CATEGORIES[number] | null>(null)
  const [catInput, setCatInput]   = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const textInputRef = useRef<HTMLInputElement>(null)
  const catInputRef  = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false); setActiveCat(null); setCatInput('')
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  useEffect(() => {
    if (activeCat && catInputRef.current) catInputRef.current.focus()
  }, [activeCat])

  const applyChip = (field: SimFilterField, value: string, display?: string) => {
    upsertChip({ field, label: SIM_FIELD_LABELS[field], value, display: display || value })
    setActiveCat(null); setCatInput(''); setOpen(false)
  }

  const availableCats = SIM_CATEGORIES.filter(c => !chips.some(ch => ch.field === c.field))
  const catOptions = activeCat?.type === 'autocomplete'
    ? (options[activeCat.field as SimFilterField] || []).filter(o => o.toLowerCase().includes(catInput.toLowerCase()))
    : []

  const isNumberType = activeCat?.type === 'number'
  const isTextType   = activeCat?.type === 'text'

  return (
    <SmartSearchBase
      containerRef={containerRef} textInputRef={textInputRef} catInputRef={catInputRef}
      open={open} setOpen={setOpen}
      activeCat={activeCat} setActiveCat={setActiveCat}
      catInput={catInput} setCatInput={setCatInput}
      chips={chips.map(c => ({ field: c.field, label: c.label, display: c.display }))}
      text=""
      setText={() => {}}
      hideFreeText
      onRemoveChip={f => removeChip(f as SimFilterField)}
      onClearAll={clearAll}
      availableCats={availableCats}
      catOptions={catOptions}
      placeholder="Añadir filtro…"
      onApply={(field, value, display) => applyChip(field as SimFilterField, value, display)}
      extraContent={
        activeCat?.type === 'select' ? (
          <div className="flex flex-col gap-0.5">
            {TENDENCIA_OPTIONS.map(opt => (
              <button key={opt.value} type="button"
                onClick={() => applyChip(activeCat.field as SimFilterField, opt.value, opt.label)}
                className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-left"
                style={{ background: 'none', border: 'none', cursor: 'pointer', transition: 'background 0.1s' }}
                onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.background = 'var(--c-surface-2)'}
                onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.background = 'none'}>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                  style={{ background: opt.bg, color: opt.color }}>
                  {opt.label}
                </span>
              </button>
            ))}
          </div>
        ) : (isNumberType || isTextType) ? (
          <div className="flex items-center gap-2">
            <input
              ref={catInputRef}
              type={isNumberType ? 'number' : 'text'}
              min={isNumberType ? 0 : undefined}
              step={isNumberType ? '0.01' : undefined}
              value={catInput}
              onChange={e => setCatInput(e.target.value)}
              placeholder={isNumberType ? '0.00' : `Escribir ${activeCat?.label.toLowerCase()}…`}
              onKeyDown={e => { if (e.key === 'Enter' && catInput.trim()) applyChip(activeCat!.field as SimFilterField, catInput.trim()) }}
              style={{
                flex: 1, background: 'var(--c-surface-2)', border: '1px solid var(--c-border)',
                color: 'var(--c-text-1)', borderRadius: 8, fontSize: 12,
                padding: '6px 10px', outline: 'none',
              }}
              onFocus={e => (e.target as HTMLInputElement).style.borderColor = 'var(--c-accent)'}
              onBlur={e  => (e.target as HTMLInputElement).style.borderColor = 'var(--c-border)'}
            />
            <button type="button"
              onClick={() => catInput.trim() && applyChip(activeCat!.field as SimFilterField, catInput.trim())}
              disabled={!catInput.trim()}
              style={{
                background: catInput.trim() ? 'var(--c-accent)' : 'var(--c-surface-2)',
                color: catInput.trim() ? '#fff' : 'var(--c-text-3)',
                border: 'none', borderRadius: 8, padding: '6px 14px',
                fontSize: 12, fontWeight: 600, cursor: catInput.trim() ? 'pointer' : 'not-allowed',
              }}>
              Aplicar
            </button>
          </div>
        ) : null
      }
    />
  )
}

// ── Shared base component ────────────────────────────────────────────────────

interface CatBase {
  field: string
  label: string
  icon: React.ComponentType<{ size?: number }>
  type: string
}

interface SmartSearchBaseProps {
  containerRef: React.RefObject<HTMLDivElement>
  textInputRef: React.RefObject<HTMLInputElement>
  catInputRef:  React.RefObject<HTMLInputElement>
  open: boolean
  setOpen: (v: boolean) => void
  activeCat: CatBase | null
  setActiveCat: (c: CatBase | null) => void
  catInput: string
  setCatInput: (v: string) => void
  chips: { field: string; label: string; display: string }[]
  text: string
  setText: (v: string) => void
  hideFreeText?: boolean
  onRemoveChip: (field: string) => void
  onClearAll: () => void
  availableCats: CatBase[]
  catOptions: string[]
  placeholder: string
  onApply: (field: string, value: string, display?: string) => void
  extraContent: React.ReactNode
}

function SmartSearchBase({
  containerRef, textInputRef, catInputRef,
  open, setOpen, activeCat, setActiveCat,
  catInput, setCatInput, chips, text, setText, hideFreeText,
  onRemoveChip, onClearAll, availableCats, catOptions,
  placeholder, onApply, extraContent,
}: SmartSearchBaseProps) {
  const borderColor = open ? 'var(--c-accent)' : 'var(--c-border)'
  const boxShadow   = open ? '0 0 0 3px rgba(99,102,241,0.1)' : 'none'
  const isAutocomplete = activeCat?.type === 'autocomplete'
  const isDate         = activeCat?.type === 'date'

  return (
    <div ref={containerRef} className="relative w-full" style={{ maxWidth: 600 }}>
      {/* Search bar */}
      <div
        className="flex items-center flex-wrap gap-1.5 px-2.5 min-h-[36px] rounded-lg cursor-text"
        style={{
          background: 'var(--c-surface-2)', border: `1px solid ${borderColor}`,
          boxShadow, transition: 'border-color 0.15s, box-shadow 0.15s', padding: '4px 10px',
        }}
        onClick={() => { setOpen(true); textInputRef.current?.focus() }}
      >
        <Search size={13} className="flex-shrink-0 mr-0.5" style={{ color: 'var(--c-text-3)' }} />

        {chips.map(chip => (
          <span key={chip.field}
            className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded flex-shrink-0"
            style={{ background: 'rgba(79,70,229,0.1)', color: 'var(--c-accent)', border: '1px solid rgba(79,70,229,0.2)' }}>
            <span style={{ opacity: 0.6 }}>{chip.label}:</span>
            <span>{chip.display}</span>
            <button type="button"
              onClick={e => { e.stopPropagation(); onRemoveChip(chip.field) }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', color: 'inherit', opacity: 0.5, marginLeft: 1 }}>
              <X size={9} />
            </button>
          </span>
        ))}

        {!hideFreeText && (
          <input
            ref={textInputRef}
            type="text"
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder={chips.length === 0 ? placeholder : 'Añadir filtro…'}
            style={{
              flex: 1, minWidth: 100, background: 'none', border: 'none',
              outline: 'none', fontSize: 13, color: 'var(--c-text-1)',
            }}
            onFocus={() => setOpen(true)}
          />
        )}

        {hideFreeText && chips.length === 0 && (
          <span className="text-[13px] flex-1" style={{ color: 'var(--c-text-3)', userSelect: 'none' }}>
            {placeholder}
          </span>
        )}

        {(chips.length > 0 || text) && (
          <button type="button"
            onClick={e => { e.stopPropagation(); onClearAll() }}
            style={{ color: 'var(--c-text-3)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', flexShrink: 0 }}>
            <X size={12} />
          </button>
        )}
      </div>

      {/* Dropdown */}
      {open && (
        <div className="absolute top-full left-0 right-0 mt-1.5 rounded-xl z-50"
          style={{
            background: 'var(--c-surface)', border: '1px solid var(--c-border)',
            boxShadow: '0 8px 28px rgba(0,0,0,0.13)', overflow: 'hidden',
          }}>

          {!activeCat ? (
            <div className="p-3">
              {availableCats.length > 0 ? (
                <>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-2.5" style={{ color: 'var(--c-text-3)' }}>
                    Filtrar por
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {availableCats.map(cat => (
                      <button key={cat.field} type="button"
                        onClick={() => { setActiveCat(cat); setCatInput('') }}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium transition-all"
                        style={{ background: 'var(--c-surface-2)', border: '1px solid var(--c-border)', color: 'var(--c-text-2)', cursor: 'pointer' }}
                        onMouseEnter={e => {
                          const el = e.currentTarget as HTMLButtonElement
                          el.style.background = 'rgba(79,70,229,0.08)'
                          el.style.borderColor = 'rgba(79,70,229,0.3)'
                          el.style.color = 'var(--c-accent)'
                        }}
                        onMouseLeave={e => {
                          const el = e.currentTarget as HTMLButtonElement
                          el.style.background = 'var(--c-surface-2)'
                          el.style.borderColor = 'var(--c-border)'
                          el.style.color = 'var(--c-text-2)'
                        }}>
                        <cat.icon size={12} />
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-[12px] text-center py-1" style={{ color: 'var(--c-text-3)' }}>
                  Todos los filtros aplicados
                </p>
              )}
              {chips.length > 0 && (
                <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--c-border)' }}>
                  <button type="button" onClick={onClearAll}
                    className="text-[11px] font-medium"
                    style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer' }}>
                    Limpiar todos los filtros
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="p-3">
              <div className="flex items-center gap-2 mb-3">
                <button type="button"
                  onClick={() => { setActiveCat(null); setCatInput('') }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', color: 'var(--c-text-3)' }}>
                  <ChevronLeft size={14} />
                </button>
                <span className="text-[12px] font-semibold" style={{ color: 'var(--c-text-1)' }}>
                  {activeCat.label}
                </span>
              </div>

              {/* select/number/text handled via extraContent */}
              {extraContent}

              {/* date */}
              {isDate && (
                <div className="flex items-center gap-2">
                  <input ref={catInputRef} type="date" value={catInput}
                    onChange={e => setCatInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && catInput) onApply(activeCat.field, catInput) }}
                    style={{
                      flex: 1, background: 'var(--c-surface-2)', border: '1px solid var(--c-border)',
                      color: 'var(--c-text-1)', borderRadius: 8, fontSize: 12, padding: '6px 10px', outline: 'none',
                    }}
                    onFocus={e => (e.target as HTMLInputElement).style.borderColor = 'var(--c-accent)'}
                    onBlur={e  => (e.target as HTMLInputElement).style.borderColor = 'var(--c-border)'}
                  />
                  <button type="button"
                    onClick={() => catInput && onApply(activeCat.field, catInput)}
                    disabled={!catInput}
                    style={{
                      background: catInput ? 'var(--c-accent)' : 'var(--c-surface-2)',
                      color: catInput ? '#fff' : 'var(--c-text-3)',
                      border: 'none', borderRadius: 8, padding: '6px 14px',
                      fontSize: 12, fontWeight: 600, cursor: catInput ? 'pointer' : 'not-allowed',
                    }}>
                    Aplicar
                  </button>
                </div>
              )}

              {/* autocomplete */}
              {isAutocomplete && (
                <>
                  <input ref={catInputRef} type="text" value={catInput}
                    onChange={e => setCatInput(e.target.value)}
                    placeholder={`Buscar ${activeCat.label.toLowerCase()}…`}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && catInput.trim()) onApply(activeCat.field, catInput.trim())
                      if (e.key === 'Escape') setActiveCat(null)
                    }}
                    style={{
                      width: '100%', background: 'var(--c-surface-2)', border: '1px solid var(--c-border)',
                      color: 'var(--c-text-1)', borderRadius: 8, fontSize: 12,
                      padding: '6px 10px', outline: 'none', marginBottom: 8,
                    }}
                    onFocus={e => (e.target as HTMLInputElement).style.borderColor = 'var(--c-accent)'}
                    onBlur={e  => (e.target as HTMLInputElement).style.borderColor = 'var(--c-border)'}
                  />
                  <div style={{ maxHeight: 200, overflowY: 'auto' }}>
                    {catOptions.length > 0 ? catOptions.map(opt => (
                      <button key={opt} type="button"
                        onClick={() => onApply(activeCat.field, opt)}
                        style={{
                          width: '100%', textAlign: 'left', background: 'none', border: 'none',
                          cursor: 'pointer', color: 'var(--c-text-1)', fontSize: 12, padding: '6px 10px',
                          borderRadius: 8, display: 'block', transition: 'background 0.1s',
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        }}
                        onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.background = 'var(--c-surface-2)'}
                        onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.background = 'none'}>
                        {opt}
                      </button>
                    )) : (
                      <p className="text-[11px] px-2 py-2" style={{ color: 'var(--c-text-3)' }}>
                        {catInput ? `Sin resultados para "${catInput}"` : 'Cargando opciones…'}
                      </p>
                    )}
                  </div>
                  {catInput.trim() && !catOptions.some(o => o.toLowerCase() === catInput.toLowerCase()) && catOptions.length > 0 && (
                    <div style={{ borderTop: '1px solid var(--c-border)', marginTop: 8, paddingTop: 8 }}>
                      <button type="button"
                        onClick={() => onApply(activeCat.field, catInput.trim())}
                        className="flex items-center gap-1.5 text-[11px] font-medium"
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-accent)' }}>
                        <Plus size={11} /> Usar «{catInput}»
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Route labels ─────────────────────────────────────────────────────────────

const routeLabels: Record<string, string> = {
  '/dashboard':     'Dashboard',
  '/precios':       'Tabla de Precios',
  '/precios/nuevo': 'Nueva Combinación',
  '/simulacion':    'Simulación',
  '/materiales':    'Materiales',
  '/archivos':      'Archivos SAP',
  '/tipos-cambio':  'Tipos de cambio',
  '/usuarios':      'Usuarios',
  '/auditoria':     'Auditoría',
}

// ── Navbar ───────────────────────────────────────────────────────────────────

export default function Navbar() {
  const { usuario }            = useAuthStore()
  const { theme, toggleTheme } = useThemeStore()
  const { query, setQuery, clear } = useSearchStore()
  const location = useLocation()

  const isPrecios    = location.pathname === '/precios'
  const isSimulacion = location.pathname === '/simulacion'
  const isDetalle    = location.pathname.startsWith('/precios/') && location.pathname !== '/precios/nuevo'
  const pageLabel    = isDetalle ? 'Detalle de Precio' : (routeLabels[location.pathname] ?? '')

  useEffect(() => {
    clear()
    usePreciosFilterStore.getState().clearAll()
    useSimulacionFilterStore.getState().clearAll()
  }, [location.pathname])

  return (
    <div
      className="flex items-center gap-3 px-5 flex-shrink-0"
      style={{ height: 54, borderBottom: '1px solid var(--c-border)', background: 'var(--c-surface)' }}
    >
      {pageLabel && (
        <div className="flex-shrink-0">
          <span className="text-[13px] font-semibold"
            style={{ color: 'var(--c-text-2)', fontFamily: 'Red Hat Display, sans-serif' }}>
            {pageLabel}
          </span>
        </div>
      )}

      <div className="flex-1 flex justify-center">
        {isPrecios ? (
          <PreciosSmartSearch />
        ) : isSimulacion ? (
          <SimulacionSmartSearch />
        ) : (
          <div className="relative w-full max-w-xs">
            <Search size={13}
              className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--c-text-3)' }} />
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Buscar en la tabla…"
              className="w-full text-[13px] transition-all"
              style={{
                background: 'var(--c-surface-2)', border: '1px solid var(--c-border)',
                borderRadius: 8, padding: '6px 30px 6px 30px', color: 'var(--c-text-1)', outline: 'none',
              }}
              onFocus={e => {
                ;(e.target as HTMLInputElement).style.borderColor = 'var(--c-accent)'
                ;(e.target as HTMLInputElement).style.boxShadow  = '0 0 0 3px rgba(99,102,241,0.1)'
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
        )}
      </div>

      <div className="flex items-center gap-1.5 flex-shrink-0">
        <button onClick={toggleTheme}
          title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          className="w-8 h-8 flex items-center justify-center rounded-lg transition-all duration-150"
          style={{ background: 'var(--c-surface-2)', border: '1px solid var(--c-border)', color: 'var(--c-text-3)', cursor: 'pointer' }}
          onMouseEnter={e => {
            ;(e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--c-accent)'
            ;(e.currentTarget as HTMLButtonElement).style.color = 'var(--c-accent)'
          }}
          onMouseLeave={e => {
            ;(e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--c-border)'
            ;(e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-3)'
          }}>
          {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
        </button>

        <div className="w-px h-5 mx-1" style={{ background: 'var(--c-border)' }} />

        <div className="flex items-center gap-2 pl-1 pr-3 py-1 rounded-full cursor-default"
          style={{ background: 'var(--c-surface-2)', border: '1px solid var(--c-border)' }}>
          <div className="w-6 h-6 rounded-full flex items-center justify-center text-white flex-shrink-0"
            style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #818cf8 100%)', fontSize: 9, fontWeight: 700 }}>
            {usuario?.nombre.split(' ').slice(0, 2).map(n => n[0]).join('') || 'U'}
          </div>
          <div className="hidden sm:block leading-none">
            <div className="text-[12px] font-semibold" style={{ color: 'var(--c-text-1)' }}>{usuario?.nombre}</div>
            <div className="text-[10px] capitalize mt-0.5" style={{ color: 'var(--c-text-3)' }}>
              {usuario?.rol?.replace(/_/g, ' ')}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
