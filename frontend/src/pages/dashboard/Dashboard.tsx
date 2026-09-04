import { useEffect, useState, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { TrendingUp, Clock, CheckCircle, Users, ArrowUpRight, RefreshCw, ArrowRight, Plus, Columns3, ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react'
import TableScroll from '../../components/TableScroll'
import ColumnFilterChips from '../../components/ColumnFilterChips'
import { useColumnFilters } from '../../hooks/useColumnFilters'
import api from '../../services/api'
import { useAuthStore } from '../../stores/authStore'
import { useSortPrefs } from '../../hooks/useSortPrefs'

// ── Column definitions ─────────────────────────────────────────────────────
const COLS = [
  { id: 'material', label: 'Material',  width: '22%' },
  { id: 'cliente',  label: 'Cliente',   width: '18%' },
  { id: 'vendedor', label: 'Vendedor',  width: '14%' },
  { id: 'base',     label: 'Base',      width: '13%' },
  { id: 'mxn',      label: 'MXN',       width: '13%' },
  { id: 'estado',   label: 'Estado',    width: '9%'  },
  { id: 'periodo',  label: 'Periodo',   width: '9%'  },
] as const
type ColId = typeof COLS[number]['id']
const DEFAULT_VISIBLE: ColId[] = ['material', 'cliente', 'vendedor', 'base', 'mxn', 'estado', 'periodo']
const FILTERABLE_COLS: ColId[] = COLS.map(c => c.id)
const COL_LABELS = Object.fromEntries(COLS.map(c => [c.id, c.label])) as Record<ColId, string>

function getDashFilterValues(r: Registro, col: ColId): string[] {
  switch (col) {
    case 'material':
      return [r.material, r.material_codigo].filter(Boolean)
    case 'cliente':
      return [r.cliente, r.punto_entrega].filter(Boolean)
    case 'vendedor':
      return r.vendedor ? [r.vendedor] : []
    case 'base':
      return [r.moneda_base, r.precio_base].filter(Boolean) as string[]
    case 'mxn':
      return r.precio_exworks_mxn ? [r.precio_exworks_mxn] : []
    case 'estado':
      return r.status ? [r.status] : []
    case 'periodo':
      return r.periodo_inicio ? [r.periodo_inicio] : []
    default:
      return []
  }
}

function useColumnPrefs(userId: number | undefined) {
  const key = userId ? `dashboard_cols_${userId}` : null

  const [visible, setVisible] = useState<ColId[]>(() => {
    if (!key) return DEFAULT_VISIBLE
    try {
      const saved = localStorage.getItem(key)
      if (saved) return JSON.parse(saved) as ColId[]
    } catch { /* ignore */ }
    return DEFAULT_VISIBLE
  })

  // Re-load when userId is known (first render may have userId undefined)
  const loaded = useRef(false)
  useEffect(() => {
    if (!key || loaded.current) return
    loaded.current = true
    try {
      const saved = localStorage.getItem(key)
      if (saved) setVisible(JSON.parse(saved) as ColId[])
    } catch { /* ignore */ }
  }, [key])

  const toggle = (id: ColId) => {
    setVisible(prev => {
      const next = prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
      // Ensure at least 1 column stays visible
      const result = next.length === 0 ? prev : next
      if (key) localStorage.setItem(key, JSON.stringify(result))
      return result
    })
  }

  return { visible, toggle }
}

type DashSortKey = 'material' | 'cliente' | 'vendedor' | 'precio_exworks_mxn' | 'porcentaje_ganancia' | 'status' | 'periodo_inicio'

function DashSortIcon({ col, sortKey, sortDir }: { col: DashSortKey; sortKey: DashSortKey | null; sortDir: 'asc' | 'desc' }) {
  if (sortKey !== col) return <ChevronsUpDown size={10} className="ml-0.5 inline opacity-25" />
  return sortDir === 'asc'
    ? <ChevronUp size={10} className="ml-0.5 inline" style={{ color: 'var(--c-accent)' }} />
    : <ChevronDown size={10} className="ml-0.5 inline" style={{ color: 'var(--c-accent)' }} />
}

interface Registro {
  id: number; fk_vendedor: number; fk_cliente: number; material: string; material_codigo: string; cliente: string
  vendedor: string; punto_entrega: string; moneda_base: string; precio_base: string
  precio_exworks_mxn: string; porcentaje_ganancia: string | null
  ganancia_minima_pct: string | null; status: string; periodo_inicio: string | null
}

const statusConfig: Record<string, { label: string; bg: string; color: string }> = {
  borrador:  { label: 'Borrador',  bg: 'var(--chip-borrador-bg)',  color: 'var(--chip-borrador-fg)'  },
  pendiente: { label: 'Pendiente', bg: 'var(--chip-pendiente-bg)', color: 'var(--chip-pendiente-fg)' },
  aprobado:  { label: 'Aprobado',  bg: 'var(--chip-aprobado-bg)',  color: 'var(--chip-aprobado-fg)'  },
  publicado: { label: 'Publicado', bg: 'var(--chip-publicado-bg)', color: 'var(--chip-publicado-fg)' },
}

const currencyFlagCode: Record<string, string> = { MXN: 'mx', USD: 'us', EUR: 'eu', YEN: 'jp' }

export default function DashboardView({
  onVerTabla,
  registros: registrosProp,
  loading: loadingProp,
}: {
  onVerTabla?: (filter?: { status?: string | null; soloFicha?: boolean }) => void
  registros?: Array<{
    id: number
    fk_vendedor: number
    fk_cliente: number | null
    cliente: string
    material: string
    vendedor: string
    punto_entrega: string
    moneda_base: string | null
    precio_base: string | null
    precio_exworks_mxn: string | null
    porcentaje_ganancia: string | null
    ganancia_minima_pct: string | null
    status: string
    periodo_inicio: string | null
  }>
  loading?: boolean
}) {
  const navigate  = useNavigate()
  const goTabla = (filter?: { status?: string | null; soloFicha?: boolean }) => {
    if (onVerTabla) onVerTabla(filter)
    else navigate('/precios')
  }
  const { usuario } = useAuthStore()
  const [registrosLocal, setRegistrosLocal] = useState<Registro[]>([])
  const [loadingLocal, setLoadingLocal] = useState(true)
  const embedded = registrosProp !== undefined
  const registros = (registrosProp as Registro[] | undefined) ?? registrosLocal
  const loading = loadingProp ?? loadingLocal
  const [hoveredId,   setHoveredId]   = useState<number | null>(null)
  const [filtroVendedor, setFiltroVendedor] = useState<'mio' | 'todos'>('todos')
  const [showColPicker, setShowColPicker] = useState(false)
  const colPickerRef = useRef<HTMLDivElement>(null)
  const { visible: visibleCols, toggle: toggleCol } = useColumnPrefs(usuario?.id)
  const { sortKey: dashSortKey, sortDir: dashSortDir, handleSort: dashHandleSort } = useSortPrefs<DashSortKey>('dashboard')

  const dashLabelFor = (col: ColId, value: string) => {
    if (col === 'estado') return statusConfig[value]?.label ?? value
    return value || '—'
  }

  const {
    colFilterPanel,
    renderFilterHeader,
    filterRows,
    colFiltersActivos,
    clearAllColFilters,
    clearColFilter,
    selectedValuesForCol,
    colFilterLabels,
  } = useColumnFilters<ColId, Registro>({
    filterableCols: FILTERABLE_COLS,
    data: registros,
    getValues: getDashFilterValues,
    colLabels: COL_LABELS,
    labelFor: dashLabelFor,
  })

  // Cerrar popover al hacer click fuera
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (colPickerRef.current && !colPickerRef.current.contains(e.target as Node)) {
        setShowColPicker(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  useEffect(() => {
    let cancelled = false

    if (embedded) {
      setLoadingLocal(false)
      return () => { cancelled = true }
    }

    api.get('/tabla-general/detalle').then(tablaRes => {
      if (cancelled) return
      const rows = (tablaRes.data as Array<Registro & { id: number | null }>).filter(
        (r): r is Registro => r.id != null,
      )
      setRegistrosLocal(rows)
    }).catch(() => {}).finally(() => {
      if (!cancelled) setLoadingLocal(false)
    })
    return () => { cancelled = true }
  }, [embedded])

  const stats = {
    total:      registros.length,
    pendientes: registros.filter(r => r.status === 'pendiente').length,
    aprobadas:  registros.filter(r => r.status === 'aprobado').length,
    clientes:   new Set(registros.map(r => r.fk_cliente).filter(Boolean)).size,
  }

  const registrosFiltrados = useMemo(() => {
    let data = filtroVendedor === 'mio'
      ? registros.filter(r => r.fk_vendedor === usuario?.id)
      : registros
    data = filterRows(data)
    if (dashSortKey) {
      data = [...data].sort((a, b) => {
        if (dashSortKey === 'precio_exworks_mxn' || dashSortKey === 'porcentaje_ganancia') {
          const va = parseFloat(a[dashSortKey] || '0'), vb = parseFloat(b[dashSortKey] || '0')
          return dashSortDir === 'asc' ? va - vb : vb - va
        }
        return dashSortDir === 'asc'
          ? String(a[dashSortKey] || '').localeCompare(String(b[dashSortKey] || ''))
          : String(b[dashSortKey] || '').localeCompare(String(a[dashSortKey] || ''))
      })
    }
    return data
  }, [registros, filtroVendedor, usuario?.id, dashSortKey, dashSortDir, filterRows, colFiltersActivos])

  const fmtMXN = (val: string | null) => {
    if (!val) return '—'
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 }).format(parseFloat(val))
  }
  const fmtBase = (val: string | null) => {
    if (!val) return '—'
    return new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(parseFloat(val))
  }

  const surface: React.CSSProperties = {
    background: 'var(--c-surface)',
    border: '1px solid var(--c-border)',
    boxShadow: 'var(--c-card-shadow)',
    borderRadius: 12,
  }

  const metrics = [
    {
      label: 'Combinaciones',
      sub: 'total registradas',
      value: stats.total,
      color: '#475569',
      icon: TrendingUp,
      onClick: () => goTabla({ soloFicha: true }),
    },
    {
      label: 'Pendientes',
      sub: 'por aprobar',
      value: stats.pendientes,
      color: '#d97706',
      icon: Clock,
      onClick: () => goTabla({ status: 'pendiente', soloFicha: true }),
    },
    {
      label: 'Aprobadas',
      sub: 'este periodo',
      value: stats.aprobadas,
      color: '#16a34a',
      icon: CheckCircle,
      onClick: () => goTabla({ status: 'aprobado', soloFicha: true }),
    },
    {
      label: 'Clientes',
      sub: 'en catálogo',
      value: stats.clientes,
      color: '#2563eb',
      icon: Users,
      onClick: () => goTabla({ soloFicha: true }),
    },
  ]

  const filtroToggle = (
    <div className="flex items-center rounded-lg overflow-hidden"
      style={{ border: '1px solid var(--c-border)', background: 'var(--c-surface-2)' }}>
      {(['mio', 'todos'] as const).map(opt => (
        <button key={opt} type="button"
          onClick={() => setFiltroVendedor(opt)}
          className="px-3 py-1.5 text-[11px] font-semibold transition-all"
          style={{
            background: filtroVendedor === opt ? '#00ae8e' : 'transparent',
            color: filtroVendedor === opt ? '#fff' : 'var(--c-text-3)',
            border: 'none', cursor: 'pointer',
          }}>
          {opt === 'mio'
            ? <><span className="sm:hidden">Míos</span><span className="hidden sm:inline">Mis registros</span></>
            : <><span className="sm:hidden">Todos</span><span className="hidden sm:inline">Ver todos</span></>}
        </button>
      ))}
    </div>
  )

  if (loading) return (
    <div className="flex items-center justify-center py-32">
      <div className="flex items-center gap-2" style={{ color: 'var(--c-text-3)' }}>
        <RefreshCw size={16} className="animate-spin" />
        <span className="text-sm">Cargando datos…</span>
      </div>
    </div>
  )

  return (
      <div className="space-y-4">
        {colFilterPanel}

        {/* ── Metric cards ──────────────────────────────────────────── */}
        <div className="grid grid-cols-4 gap-3 metrics-grid">
          {metrics.map((m) => (
            <div
              key={m.label}
              style={{ ...surface, cursor: 'pointer' }}
              className="px-3 py-2 relative overflow-hidden"
              onClick={m.onClick}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') m.onClick() }}
            >
              <div className="absolute top-0 right-0 w-10 h-10 rounded-full -translate-y-4 translate-x-4 pointer-events-none"
                style={{ background: `${m.color}08` }} />
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0"
                  style={{ background: `${m.color}12`, border: `1px solid ${m.color}20` }}>
                  <m.icon size={13} color={m.color} />
                </div>
                <div className="flex items-baseline gap-1.5 min-w-0 flex-1">
                  <p className="num text-lg font-bold leading-none flex-shrink-0"
                    style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.03em' }}>
                    {m.value.toLocaleString()}
                  </p>
                  <p className="text-[11px] font-semibold truncate leading-none" style={{ color: 'var(--c-text-3)' }}>
                    {m.label}
                  </p>
                  <span className="text-[9px] font-bold uppercase tracking-wide truncate ml-auto flex-shrink-0"
                    style={{ color: m.color }}>
                    {m.sub}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* ── Mis combinaciones ─────────────────────────────────────── */}
        <div style={surface}>
          <div className="px-5 py-4 flex items-center justify-between gap-3 flex-wrap"
            style={{ borderBottom: '1px solid var(--c-border)' }}>
            <div>
              <h3 className="text-[13px] font-bold"
                style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}>
                {filtroVendedor === 'mio' ? 'Mis combinaciones' : 'Todas las combinaciones'}
              </h3>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
                {filtroVendedor === 'mio' ? usuario?.nombre : 'Todos los vendedores'} · {registrosFiltrados.length} registros
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {filtroToggle}
              <div style={{ position: 'relative' }} ref={colPickerRef}>
                <button onClick={() => setShowColPicker(v => !v)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-semibold rounded-lg transition-all"
                  style={{
                    border: `1px solid ${showColPicker ? 'rgba(0,174,142,0.4)' : 'var(--c-border)'}`,
                    color: showColPicker ? 'var(--c-accent)' : 'var(--c-text-2)',
                    background: showColPicker ? 'rgba(0,174,142,0.06)' : 'transparent',
                    cursor: 'pointer',
                  }}>
                  <Columns3 size={12} />
                  Columnas
                  {visibleCols.length < COLS.length && (
                    <span className="flex items-center justify-center w-4 h-4 rounded-full text-[9px] font-bold text-white"
                      style={{ background: 'var(--c-accent)' }}>
                      {visibleCols.length}
                    </span>
                  )}
                </button>
                {showColPicker && (
                  <div className="rounded-xl overflow-hidden"
                    style={{
                      position: 'absolute',
                      top: '100%',
                      right: 0,
                      marginTop: 4,
                      zIndex: 9999, minWidth: 180,
                      background: 'var(--c-surface)',
                      border: '1px solid var(--c-border)',
                      boxShadow: '0 8px 24px rgba(0,0,0,0.14)',
                    }}>
                    <div className="px-3 py-2" style={{ borderBottom: '1px solid var(--c-border)' }}>
                      <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--c-text-3)' }}>
                        Columnas visibles
                      </p>
                    </div>
                    <div className="py-1">
                      {COLS.map(col => {
                        const on = visibleCols.includes(col.id)
                        return (
                          <button key={col.id} type="button"
                            onClick={() => toggleCol(col.id)}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[12px] transition-colors"
                            style={{
                              background: 'none', border: 'none', cursor: 'pointer',
                              color: on ? 'var(--c-text-1)' : 'var(--c-text-3)',
                            }}>
                            <span className="flex items-center justify-center w-4 h-4 rounded flex-shrink-0"
                              style={{
                                background: on ? 'var(--c-accent)' : 'transparent',
                                border: `1.5px solid ${on ? 'var(--c-accent)' : 'var(--c-border-2)'}`,
                              }}>
                              {on && (
                                <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                                  <path d="M1.5 4L3.2 5.7L6.5 2.5" stroke="white" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
                                </svg>
                              )}
                            </span>
                            {col.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>

              {['vendedor', 'administrador'].includes(usuario?.rol || '') && (
                <button onClick={() => navigate('/precios/nuevo')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-semibold rounded-lg text-white"
                  style={{ background: '#00ae8e', border: 'none', cursor: 'pointer' }}>
                  <Plus size={12} /> Nueva
                </button>
              )}
              <button onClick={() => goTabla()}
                className="flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium rounded-lg transition-colors"
                style={{ border: '1px solid var(--c-border)', color: 'var(--c-text-2)', background: 'transparent', cursor: 'pointer' }}>
                Ver todas <ArrowUpRight size={11} />
              </button>
            </div>
          </div>

          {registrosFiltrados.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 gap-3" style={{ borderRadius: '0 0 12px 12px' }}>
              <div className="w-11 h-11 rounded-2xl flex items-center justify-center"
                style={{ background: 'rgba(0,174,142,0.08)', border: '1px solid rgba(0,174,142,0.15)' }}>
                <TrendingUp size={20} style={{ color: '#00ae8e' }} />
              </div>
              <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>
                Aún no tienes combinaciones registradas
              </p>
              {['vendedor', 'administrador'].includes(usuario?.rol || '') && (
                <button onClick={() => navigate('/precios/nuevo')}
                  className="flex items-center gap-2 px-4 py-2 text-[12px] font-semibold rounded-lg text-white"
                  style={{ background: '#00ae8e', border: 'none', cursor: 'pointer' }}>
                  <Plus size={13} /> Crear primera combinación
                </button>
              )}
            </div>
          ) : (
            <>
              <ColumnFilterChips
                filterableCols={FILTERABLE_COLS}
                selectedValuesForCol={selectedValuesForCol}
                colFilterLabels={colFilterLabels}
                clearColFilter={clearColFilter}
                clearAllColFilters={clearAllColFilters}
                labelFor={dashLabelFor}
              />
              <TableScroll style={{ borderRadius: registrosFiltrados.length > 8 ? 0 : '0 0 12px 12px' }}>
                <table className="w-full" style={{ tableLayout: 'fixed' }}>
                  <colgroup>
                    {COLS.filter(c => visibleCols.includes(c.id)).map(c => (
                      <col key={c.id} style={{ width: c.width }} />
                    ))}
                    <col style={{ width: 32 }} />
                  </colgroup>
                  <thead>
                    <tr>
                      {COLS.filter(c => visibleCols.includes(c.id)).map(c => {
                        const sortable = ['material','cliente','vendedor','mxn','estado','periodo'] as string[]
                        const skMap: Record<string, DashSortKey> = {
                          material: 'material', cliente: 'cliente', vendedor: 'vendedor',
                          mxn: 'precio_exworks_mxn', estado: 'status', periodo: 'periodo_inicio',
                        }
                        const sk = skMap[c.id]
                        const align = c.id === 'base' || c.id === 'mxn' ? 'right' as const : 'left' as const
                        return renderFilterHeader(c.id, c.label, {
                          thStyle: {
                            padding: '10px 16px',
                            fontSize: 10,
                            letterSpacing: '0.07em',
                            cursor: sortable.includes(c.id) ? 'pointer' : 'default',
                            userSelect: 'none',
                          },
                          align,
                          onHeaderClick: sk ? () => dashHandleSort(sk) : undefined,
                          sortButton: sk ? (
                            <span className="inline-flex items-center">
                              {c.label}
                              <DashSortIcon col={sk} sortKey={dashSortKey} sortDir={dashSortDir} />
                            </span>
                          ) : (
                            <span>{c.label}</span>
                          ),
                        })
                      })}
                      <th style={{ background: 'var(--c-surface-2)', borderBottom: '1px solid var(--c-border)' }} />
                    </tr>
                  </thead>
                  <tbody>
                    {registrosFiltrados.slice(0, 8).map((r) => {
                      const s   = statusConfig[r.status] || statusConfig.borrador
                      const pct = parseFloat(r.porcentaje_ganancia || '0')
                      const min = parseFloat(r.ganancia_minima_pct || '0')
                      const hov = hoveredId === r.id
                      const show = (id: ColId) => visibleCols.includes(id)
                      return (
                        <tr key={r.id} onClick={() => navigate(`/precios/${r.id}`)}
                          onMouseEnter={() => setHoveredId(r.id)}
                          onMouseLeave={() => setHoveredId(null)}
                          className="cursor-pointer transition-colors"
                          style={{
                            borderBottom: '1px solid var(--c-row-border)',
                            background: hov ? 'var(--c-row-hover)' : 'var(--c-surface)',
                          }}>
                          {show('material') && (
                            <td className="px-4 py-3" style={{ overflow: 'hidden', verticalAlign: 'middle' }}>
                              <div className="text-[12px] font-semibold truncate" style={{ color: 'var(--c-text-1)' }}>{r.material}</div>
                              <div className="text-[10px] font-mono mt-0.5" style={{ color: 'var(--c-text-3)' }}>{r.material_codigo}</div>
                            </td>
                          )}
                          {show('cliente') && (
                            <td className="px-4 py-3" style={{ overflow: 'hidden', verticalAlign: 'middle' }}>
                              <div className="text-[12px] truncate" style={{ color: 'var(--c-text-2)' }}>{r.cliente}</div>
                              <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--c-text-3)' }}>{r.punto_entrega}</div>
                            </td>
                          )}
                          {show('vendedor') && (
                            <td className="px-4 py-3" style={{ overflow: 'hidden', verticalAlign: 'middle' }}>
                              <div className="text-[12px] truncate" style={{ color: 'var(--c-text-2)' }}>{r.vendedor}</div>
                            </td>
                          )}
                          {show('base') && (
                            <td className="px-4 py-3" style={{ verticalAlign: 'middle' }}>
                              <div style={{ display: 'grid', gridTemplateColumns: '18px 1fr 36px', alignItems: 'center', gap: 4 }}>
                                <span>
                                  {currencyFlagCode[r.moneda_base] && (
                                    <span className={`fi fi-${currencyFlagCode[r.moneda_base]}`}
                                      style={{ fontSize: 12, borderRadius: 2 }} />
                                  )}
                                </span>
                                <span className="text-[12px] text-right" style={{ color: 'var(--c-text-2)', fontVariantNumeric: 'tabular-nums' }}>
                                  {fmtBase(r.precio_base)}
                                </span>
                                <span className="text-[10px] font-semibold" style={{ color: 'var(--c-text-3)' }}>
                                  {r.moneda_base}
                                </span>
                              </div>
                            </td>
                          )}
                          {show('mxn') && (
                            <td className="px-4 py-3 text-right text-[12px] font-semibold"
                              style={{ color: 'var(--c-text-1)', verticalAlign: 'middle', fontVariantNumeric: 'tabular-nums' }}>
                              {fmtMXN(r.precio_exworks_mxn)}
                              {r.porcentaje_ganancia && (
                                <div className="text-[10px] font-bold mt-0.5"
                                  style={{ color: pct >= min ? '#16a34a' : '#dc2626' }}>
                                  {pct.toFixed(1)}%
                                </div>
                              )}
                            </td>
                          )}
                          {show('estado') && (
                            <td className="px-4 py-3" style={{ verticalAlign: 'middle' }}>
                              <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider"
                                style={{ background: s.bg, color: s.color }}>
                                {s.label}
                              </span>
                            </td>
                          )}
                          {show('periodo') && (
                            <td className="px-4 py-3 text-[11px]" style={{ color: 'var(--c-text-3)', verticalAlign: 'middle' }}>
                              {r.periodo_inicio || '—'}
                            </td>
                          )}
                          <td className="px-3 py-3" style={{ verticalAlign: 'middle' }}>
                            <ArrowRight size={12} className="transition-all duration-150"
                              style={{ color: '#00ae8e', opacity: hov ? 1 : 0, transform: hov ? 'translateX(0)' : 'translateX(-3px)' }} />
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </TableScroll>

              {registrosFiltrados.length > 8 && (
                <div className="px-5 py-3" style={{ borderTop: '1px solid var(--c-border)', borderRadius: '0 0 12px 12px' }}>
                  <button onClick={() => goTabla()}
                    className="text-[12px] font-medium flex items-center gap-1 transition-colors"
                    style={{ color: '#00ae8e', background: 'none', border: 'none', cursor: 'pointer' }}>
                    Ver {registrosFiltrados.length - 8} más <ArrowUpRight size={11} />
                  </button>
                </div>
              )}
            </>
          )}
        </div>

      </div>
  )
}
