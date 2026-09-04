import { useEffect, useState, useRef, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, TrendingUp, TrendingDown, Minus } from 'lucide-react'
import Layout from '../../components/Layout'
import ThemeToggle from '../../components/ThemeToggle'
import TableScroll from '../../components/TableScroll'
import ColumnFilterChips from '../../components/ColumnFilterChips'
import { useColumnFilters } from '../../hooks/useColumnFilters'
import api from '../../services/api'

interface Movimiento {
  id: number
  fk_tabla_general: number
  tipo: string
  precio_base: string | null
  moneda_base: string | null
  precio_exworks_mxn: string | null
  notas: string | null
  usuario: string
  created_at: string | null
}

const TIPO_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  creacion:      { label: 'Creación',      color: '#00ae8e', bg: 'rgba(0,174,142,0.12)'  },
  actualizacion: { label: 'Actualización', color: '#f59e0b', bg: 'rgba(245,158,11,0.12)'  },
  revision:      { label: 'Revisión',      color: '#22c55e', bg: 'rgba(34,197,94,0.12)'   },
}

type MovColFilterId = 'fecha' | 'tipo' | 'precio_mxn' | 'delta' | 'vendedor' | 'notas' | 'registro'
const FILTERABLE_COLS: MovColFilterId[] = ['fecha', 'tipo', 'precio_mxn', 'delta', 'vendedor', 'notas', 'registro']
const COL_LABELS: Record<MovColFilterId, string> = {
  fecha: 'Fecha',
  tipo: 'Tipo',
  precio_mxn: 'Precio MXN',
  delta: 'Δ vs anterior',
  vendedor: 'Vendedor',
  notas: 'Notas',
  registro: 'Registro',
}

interface MovDisplayRow extends Movimiento {
  fechaLabel: string
  tipoLabel: string
  precioLabel: string
  deltaLabel: string
  deltaNum: number | null
  registroLabel: string
}

const fmtMXN = (v: number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 }).format(v)

const fmtDate = (iso: string | null) => {
  if (!iso) return '—'
  return new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(iso))
}

function buildMovDisplayRows(movimientos: Movimiento[]): MovDisplayRow[] {
  const asc = [...movimientos].sort((a, b) => {
    const ta = a.created_at ? new Date(a.created_at).getTime() : 0
    const tb = b.created_at ? new Date(b.created_at).getTime() : 0
    return ta - tb
  })
  return asc.map((m, i) => {
    const prev = i > 0 ? asc[i - 1] : null
    const prevPrice = prev?.precio_exworks_mxn ? parseFloat(prev.precio_exworks_mxn) : null
    const curPrice = m.precio_exworks_mxn ? parseFloat(m.precio_exworks_mxn) : null
    const delta = curPrice != null && prevPrice != null && prevPrice > 0
      ? ((curPrice - prevPrice) / prevPrice) * 100 : null
    const deltaLabel = delta != null ? `${delta > 0 ? '+' : ''}${delta.toFixed(2)}%` : '—'
    return {
      ...m,
      fechaLabel: fmtDate(m.created_at),
      tipoLabel: TIPO_CONFIG[m.tipo]?.label ?? m.tipo,
      precioLabel: curPrice != null ? fmtMXN(curPrice) : '—',
      deltaLabel,
      deltaNum: delta,
      registroLabel: String(m.fk_tabla_general),
    }
  }).reverse()
}

function getMovFilterValues(row: MovDisplayRow, col: MovColFilterId): string[] {
  switch (col) {
    case 'fecha': return row.created_at ? [row.fechaLabel] : []
    case 'tipo': return [row.tipoLabel]
    case 'precio_mxn': return row.precio_exworks_mxn ? [row.precioLabel, row.precio_exworks_mxn] : ['—']
    case 'delta': return [row.deltaLabel]
    case 'vendedor': return row.usuario ? [row.usuario] : []
    case 'notas': return row.notas ? [row.notas] : ['—']
    case 'registro': return [row.registroLabel]
    default: return []
  }
}

const fmtDateShort = (iso: string | null) => {
  if (!iso) return ''
  return new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', year: '2-digit' }).format(new Date(iso))
}

// ── Interactive SVG chart ──────────────────────────────────────────────────
interface ChartPoint {
  x: number; y: number
  precio: number; tipo: string
  date: string; usuario: string; notas: string | null
  delta: number | null // % vs previous
  fk_tabla_general: number
}

function InteractiveChart({ points, minP, maxP }: {
  points: ChartPoint[]
  minP: number
  maxP: number
}) {
  const [hovered, setHovered] = useState<number | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  const W = 900; const H = 280
  const PAD = { top: 28, right: 32, bottom: 44, left: 84 }
  const chartH = H - PAD.top - PAD.bottom
  const rangeP = maxP - minP || 1

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(t => ({
    val: minP + t * rangeP,
    y: PAD.top + chartH - t * chartH,
  }))

  const polyline = points.map(p => `${p.x},${p.y}`).join(' ')
  const hp = hovered !== null ? points[hovered] : null

  return (
    <div style={{ position: 'relative' }}>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
        onMouseLeave={() => setHovered(null)}>

        {/* Grid */}
        {yTicks.map((t, i) => (
          <g key={i}>
            <line x1={PAD.left} x2={W - PAD.right} y1={t.y} y2={t.y}
              stroke="var(--c-border)" strokeWidth={0.7} strokeDasharray="4,4" />
            <text x={PAD.left - 10} y={t.y + 4} textAnchor="end" fontSize={9.5}
              fill="var(--c-text-3)" fontFamily="monospace">
              {fmtMXN(t.val)}
            </text>
          </g>
        ))}

        {/* Area */}
        {points.length > 1 && (
          <polygon
            points={`${points[0].x},${PAD.top + chartH} ${polyline} ${points[points.length - 1].x},${PAD.top + chartH}`}
            fill="rgba(0,174,142,0.05)" />
        )}

        {/* Line */}
        {points.length > 1 && (
          <polyline points={polyline} fill="none"
            stroke="rgba(0,174,142,0.45)" strokeWidth={2} strokeLinejoin="round" />
        )}

        {/* Vertical hover line */}
        {hp && (
          <line x1={hp.x} x2={hp.x} y1={PAD.top} y2={PAD.top + chartH}
            stroke="var(--c-accent)" strokeWidth={1} strokeDasharray="3,3" opacity={0.5} />
        )}

        {/* Points */}
        {points.map((p, i) => {
          const cfg = TIPO_CONFIG[p.tipo] || TIPO_CONFIG.creacion
          const isHov = hovered === i
          return (
            <g key={i} style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHovered(i)}>
              {/* Hit area */}
              <circle cx={p.x} cy={p.y} r={18} fill="transparent" />
              {/* Dot */}
              <circle cx={p.x} cy={p.y} r={isHov ? 7 : 5}
                fill={cfg.color} stroke="var(--c-surface)" strokeWidth={2.5}
                style={{ transition: 'r 0.1s' }} />
              {/* Date label */}
              <text x={p.x} y={PAD.top + chartH + 16} textAnchor="middle"
                fontSize={9} fill="var(--c-text-3)" fontFamily="sans-serif">
                {fmtDateShort(p.date)}
              </text>
            </g>
          )
        })}
      </svg>

      {/* Floating tooltip */}
      {hp && (() => {
        const cfg = TIPO_CONFIG[hp.tipo] || TIPO_CONFIG.creacion
        // Position as percentage of SVG
        const pctX = (hp.x / W) * 100
        const left = pctX > 70 ? undefined : `${pctX}%`
        const right = pctX > 70 ? `${100 - pctX}%` : undefined
        return (
          <div style={{
            position: 'absolute', top: `${(hp.y / H) * 100 - 2}%`,
            left, right,
            transform: 'translateY(-100%)',
            background: 'var(--c-surface)',
            border: '1px solid var(--c-border)',
            borderRadius: 10, padding: '10px 14px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
            minWidth: 200, pointerEvents: 'none', zIndex: 10,
          }}>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                style={{ background: cfg.bg, color: cfg.color }}>
                {cfg.label}
              </span>
              <span className="text-[11px]" style={{ color: 'var(--c-text-3)' }}>
                {fmtDate(hp.date)}
              </span>
            </div>
            <div className="text-[15px] font-bold mb-1" style={{ color: 'var(--c-text-1)', fontFamily: 'Red Hat Display, sans-serif' }}>
              {fmtMXN(hp.precio)}
            </div>
            {hp.delta !== null && (
              <div className="text-[12px] font-semibold mb-1"
                style={{ color: hp.delta > 0 ? '#22c55e' : hp.delta < 0 ? '#ef4444' : 'var(--c-text-3)' }}>
                {hp.delta > 0 ? '▲' : hp.delta < 0 ? '▼' : '—'} {Math.abs(hp.delta).toFixed(2)}% vs anterior
              </div>
            )}
            <div className="text-[11px]" style={{ color: 'var(--c-text-3)' }}>{hp.usuario}</div>
            {hp.notas && (
              <div className="text-[11px] mt-1 pt-1" style={{ color: 'var(--c-text-2)', borderTop: '1px solid var(--c-border)' }}>
                {hp.notas}
              </div>
            )}
          </div>
        )
      })()}
    </div>
  )
}

// ── Main page ──────────────────────────────────────────────────────────────
export default function MovimientosPrecios() {
  const navigate = useNavigate()
  const [params] = useSearchParams()

  const clienteId   = params.get('clienteId')
  const materialId  = params.get('materialId')
  const clienteNombre  = params.get('clienteNombre') || `Cliente ${clienteId}`
  const materialNombre = params.get('materialNombre') || `Material ${materialId}`

  const [movimientos, setMovimientos] = useState<Movimiento[]>([])
  const [loading, setLoading] = useState(true)

  const displayRows = useMemo(() => buildMovDisplayRows(movimientos), [movimientos])

  const {
    colFilterPanel,
    renderFilterHeader,
    filterRows,
    colFiltersActivos,
    clearAllColFilters,
    clearColFilter,
    selectedValuesForCol,
    colFilterLabels,
  } = useColumnFilters<MovColFilterId, MovDisplayRow>({
    filterableCols: FILTERABLE_COLS,
    data: displayRows,
    getValues: getMovFilterValues,
    colLabels: COL_LABELS,
  })

  const movimientosFiltrados = useMemo(
    () => filterRows(displayRows),
    [displayRows, filterRows, colFiltersActivos],
  )

  useEffect(() => {
    if (!clienteId || !materialId) { navigate('/precios'); return }
    setLoading(true)
    api.get('/tabla-general/movimientos/por-cliente-material', {
      params: { fk_cliente: clienteId, fk_material: materialId }
    })
      .then(res => setMovimientos(res.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [clienteId, materialId, navigate])

  // ── Derived data ──────────────────────────────────────────────────────
  const conPrecio = movimientos.filter(m => m.precio_exworks_mxn && m.created_at)

  const W = 900; const H = 280
  const PAD = { top: 28, right: 32, bottom: 44, left: 84 }
  const chartW = W - PAD.left - PAD.right
  const chartH = H - PAD.top - PAD.bottom

  const prices = conPrecio.map(m => parseFloat(m.precio_exworks_mxn!))
  const minP = prices.length ? Math.min(...prices) : 0
  const maxP = prices.length ? Math.max(...prices) : 1
  const rangeP = maxP - minP || 1

  const chartPoints: ChartPoint[] = conPrecio.map((m, i, arr) => {
    const precio = parseFloat(m.precio_exworks_mxn!)
    const prev = i > 0 ? parseFloat(arr[i - 1].precio_exworks_mxn!) : null
    const delta = prev != null && prev > 0 ? ((precio - prev) / prev) * 100 : null
    return {
      x: PAD.left + (arr.length === 1 ? chartW / 2 : (i / (arr.length - 1)) * chartW),
      y: PAD.top + chartH - ((precio - minP) / rangeP) * chartH,
      precio, tipo: m.tipo,
      date: m.created_at!, usuario: m.usuario, notas: m.notas,
      delta, fk_tabla_general: m.fk_tabla_general,
    }
  })

  const precioActual  = prices.length ? prices[prices.length - 1] : null
  const precioInicial = prices.length ? prices[0] : null
  const variacionTotal = precioInicial && precioActual && precioInicial > 0
    ? ((precioActual - precioInicial) / precioInicial) * 100 : null

  const cardStyle = { background: 'var(--c-surface)', border: '1px solid var(--c-border)' }
  const labelStyle = { color: 'var(--c-text-3)', fontFamily: 'Red Hat Display, sans-serif' }

  const pageToolbar = (
    <div className="flex flex-wrap items-center gap-3 px-5 py-2.5">
      <div className="flex-shrink-0 min-w-[120px]">
        <p className="text-[15px] font-bold leading-tight"
          style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}>
          {materialNombre}
        </p>
        <p className="text-[11px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
          {clienteNombre} · Movimientos históricos
        </p>
      </div>
      <div className="flex-1 min-w-[180px] flex justify-center" />
      <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
        <button onClick={() => navigate('/precios')}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl transition-colors"
          style={{ border: '1px solid var(--c-border)', color: 'var(--c-text-2)', background: 'transparent', cursor: 'pointer' }}>
          <ArrowLeft size={14} /> Volver
        </button>
        <div className="w-px h-5 mx-0.5" style={{ background: 'var(--c-border)' }} />
        <ThemeToggle />
      </div>
    </div>
  )

  return (
    <Layout hideNavbar toolbar={pageToolbar}>
      {colFilterPanel}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>Cargando…</p>
        </div>
      ) : (
        <>
          {/* Stats row */}
          <div className="grid grid-cols-4 gap-3 mb-4 metrics-grid">
            {[
              {
                label: 'Precio inicial',
                value: precioInicial != null ? fmtMXN(precioInicial) : '—',
                sub: conPrecio.length ? fmtDateShort(conPrecio[0].created_at) : '',
                color: 'var(--c-text-1)',
              },
              {
                label: 'Precio actual',
                value: precioActual != null ? fmtMXN(precioActual) : '—',
                sub: conPrecio.length ? fmtDateShort(conPrecio[conPrecio.length - 1].created_at) : '',
                color: 'var(--c-text-1)',
              },
              {
                label: 'Variación total',
                value: variacionTotal != null ? `${variacionTotal > 0 ? '+' : ''}${variacionTotal.toFixed(2)}%` : '—',
                sub: variacionTotal != null && precioInicial != null && precioActual != null
                  ? `${fmtMXN(Math.abs(precioActual - precioInicial))} ${variacionTotal >= 0 ? 'más' : 'menos'}`
                  : '',
                color: variacionTotal == null ? 'var(--c-text-1)' : variacionTotal > 0 ? '#22c55e' : variacionTotal < 0 ? '#ef4444' : 'var(--c-text-3)',
              },
              {
                label: 'Total eventos',
                value: String(movimientos.length),
                sub: `${movimientos.filter(m => m.tipo === 'actualizacion').length} actualizaciones · ${movimientos.filter(m => m.tipo === 'revision').length} revisiones`,
                color: 'var(--c-accent)',
              },
            ].map((stat, i) => (
              <div key={i} className="rounded-xl p-4" style={cardStyle}>
                <p className="text-[10px] font-semibold uppercase tracking-widest mb-2" style={labelStyle}>
                  {stat.label}
                </p>
                <p className="text-[18px] font-bold leading-none" style={{ color: stat.color, fontFamily: 'Red Hat Display, sans-serif' }}>
                  {stat.value}
                </p>
                {stat.sub && (
                  <p className="text-[11px] mt-1.5" style={{ color: 'var(--c-text-3)' }}>{stat.sub}</p>
                )}
              </div>
            ))}
          </div>

          {/* Chart card */}
          <div className="rounded-xl p-5 mb-4" style={cardStyle}>
            <div className="flex items-center justify-between mb-4">
              <p className="text-[11px] font-semibold uppercase tracking-widest" style={labelStyle}>
                Evolución del precio exworks MXN
              </p>
              <div className="flex items-center gap-4">
                {Object.entries(TIPO_CONFIG).map(([key, cfg]) => (
                  <div key={key} className="flex items-center gap-1.5">
                    <div className="w-2 h-2 rounded-full" style={{ background: cfg.color }} />
                    <span className="text-[11px]" style={{ color: 'var(--c-text-3)' }}>{cfg.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {chartPoints.length === 0 ? (
              <p className="text-[13px] text-center py-12" style={{ color: 'var(--c-text-3)' }}>
                Sin datos de precio registrados aún
              </p>
            ) : (
              <InteractiveChart points={chartPoints} minP={minP} maxP={maxP} />
            )}
          </div>

          {/* Detail table */}
          <div className="rounded-xl overflow-hidden" style={cardStyle}>
            <div className="px-5 py-3" style={{ borderBottom: '1px solid var(--c-border)' }}>
              <p className="text-[11px] font-semibold uppercase tracking-widest" style={labelStyle}>
                Detalle de eventos
              </p>
            </div>

            {movimientos.length === 0 ? (
              <p className="text-[13px] text-center py-10" style={{ color: 'var(--c-text-3)' }}>
                No hay eventos registrados para esta combinación
              </p>
            ) : (
              <>
                <ColumnFilterChips
                  filterableCols={FILTERABLE_COLS}
                  selectedValuesForCol={selectedValuesForCol}
                  colFilterLabels={colFilterLabels}
                  clearColFilter={clearColFilter}
                  clearAllColFilters={clearAllColFilters}
                />
                <TableScroll>
                  <table className="w-full text-sm">
                    <thead>
                      <tr>
                        {FILTERABLE_COLS.map(col => renderFilterHeader(col, COL_LABELS[col], {
                          thStyle: { padding: '10px 16px', fontSize: 10, letterSpacing: '0.07em', whiteSpace: 'nowrap' },
                        }))}
                      </tr>
                    </thead>
                    <tbody>
                      {movimientosFiltrados.map((m, idx) => {
                        const cfg = TIPO_CONFIG[m.tipo] || TIPO_CONFIG.revision
                        const delta = m.deltaNum
                        const isEven = idx % 2 === 1
                        return (
                          <tr key={m.id}
                            style={{ borderBottom: '1px solid var(--c-row-border)', background: isEven ? 'var(--c-surface-2)' : 'transparent' }}>
                            <td className="px-4 py-3 text-[12px] whitespace-nowrap" style={{ color: 'var(--c-text-3)' }}>
                              {m.fechaLabel}
                            </td>
                            <td className="px-4 py-3">
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                                style={{ background: cfg.bg, color: cfg.color }}>
                                {m.tipoLabel}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-[13px] font-semibold" style={{ color: 'var(--c-text-1)' }}>
                              {m.precioLabel}
                            </td>
                            <td className="px-4 py-3">
                              {delta != null ? (
                                <div className="flex items-center gap-1 text-[12px] font-semibold"
                                  style={{ color: delta > 0 ? '#22c55e' : delta < 0 ? '#ef4444' : 'var(--c-text-3)' }}>
                                  {delta > 0
                                    ? <TrendingUp size={12} />
                                    : delta < 0
                                    ? <TrendingDown size={12} />
                                    : <Minus size={12} />}
                                  {m.deltaLabel}
                                </div>
                              ) : (
                                <span style={{ color: 'var(--c-text-3)' }}>—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-[12px]" style={{ color: 'var(--c-text-2)' }}>
                              {m.usuario}
                            </td>
                            <td className="px-4 py-3 text-[12px]" style={{ color: 'var(--c-text-2)', maxWidth: 240 }}>
                              <span className="line-clamp-2">{m.notas || '—'}</span>
                            </td>
                            <td className="px-4 py-3">
                              <button
                                onClick={() => navigate(`/precios/${m.fk_tabla_general}`)}
                                className="text-[11px] font-semibold px-2 py-1 rounded-lg transition-colors"
                                style={{ background: 'rgba(0,174,142,0.1)', color: 'var(--c-accent)', border: '1px solid rgba(0,174,142,0.2)', cursor: 'pointer' }}>
                                #{m.registroLabel}
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </TableScroll>
              </>
            )}
          </div>
        </>
      )}
    </Layout>
  )
}
