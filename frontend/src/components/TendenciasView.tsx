import { useEffect, useState, useRef, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowUpRight, Check, LineChart, X } from 'lucide-react'
import ToolbarSearch from './ToolbarSearch'
import api from '../services/api'

interface Movimiento {
  id: number
  fk_tabla_general: number
  tipo: string
  precio_exworks_mxn: string | null
  notas: string | null
  usuario: string
  created_at: string | null
}

interface Registro {
  id: number
  fk_cliente: number
  fk_material: number
  cliente: string
  material: string
  material_codigo: string | null
  precio_exworks_mxn: string | null
  periodo_inicio: string | null
}

interface MaterialItem {
  materialId: number
  material: string
  material_codigo: string | null
}

interface ClienteGrupo {
  clienteId: number
  cliente: string
  materiales: MaterialItem[]
}

interface Punto {
  date: string
  precio: number
  precioAbs?: number
  tipo: string
  usuario: string
  notas: string | null
}

interface Serie {
  id: string
  label: string
  sublabel?: string
  color: string
  puntos: Punto[]
}

type ChartKind = 'line' | 'index' | 'bars'

const PALETTE = [
  '#00ae8e', '#f59e0b', '#22c55e', '#ef4444', '#06b6d4', '#a855f7',
  '#f97316', '#10b981', '#3b82f6', '#ec4899', '#84cc16', '#14b8a6',
]

const MAX_COMPARE = 6

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

const fmtMXN = (v: number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 0 }).format(v)

const fmtDateShort = (iso: string) =>
  new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', year: '2-digit' }).format(new Date(iso))

const fmtDateLong = (iso: string) =>
  new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(iso))

function normalizeSearch(value: string) {
  return value.trim().toLowerCase()
}

function compareDates(a: string, b: string) {
  return a.localeCompare(b)
}

function movKey(clienteId: number, materialId: number) {
  return `${clienteId}-${materialId}`
}

function dayKey(iso: string) {
  return iso.slice(0, 10)
}

function periodoToIsoDate(periodo: string): string {
  const [mes, anio] = periodo.split(' ')
  const m = MESES.indexOf(mes)
  if (m < 0 || !anio) return new Date().toISOString().slice(0, 10)
  return `${anio}-${String(m + 1).padStart(2, '0')}-01`
}

function registroFallbackPunto(r: Registro): Punto | null {
  if (!r.precio_exworks_mxn) return null
  const precio = parseFloat(r.precio_exworks_mxn)
  if (!Number.isFinite(precio)) return null
  const date = r.periodo_inicio ? periodoToIsoDate(r.periodo_inicio) : new Date().toISOString().slice(0, 10)
  return { date, precio, tipo: 'actual', usuario: '—', notas: null }
}

function puntosFromMovs(movs: Movimiento[]) {
  const byDay = new Map<string, Punto>()
  for (const m of movs) {
    if (!m.created_at || m.precio_exworks_mxn == null || m.precio_exworks_mxn === '') continue
    const precio = parseFloat(m.precio_exworks_mxn)
    if (!Number.isFinite(precio)) continue
    const date = dayKey(m.created_at)
    byDay.set(date, {
      date,
      precio,
      tipo: m.tipo,
      usuario: m.usuario,
      notas: m.notas,
    })
  }
  return [...byDay.values()].sort((a, b) => compareDates(a.date, b.date))
}

function buildPuntosForCombo(movs: Movimiento[], registro?: Registro): Punto[] {
  const fromHist = puntosFromMovs(movs)
  if (fromHist.length > 0) return fromHist
  const fallback = registro ? registroFallbackPunto(registro) : null
  return fallback ? [fallback] : []
}

function clienteAvgTrend(
  grupo: ClienteGrupo,
  movData: Record<string, Movimiento[]>,
  registroLookup: Map<string, Registro>,
): Punto[] {
  const byDate = new Map<string, { prices: number[]; tipo: string; usuario: string; notas: string | null }>()
  for (const m of grupo.materiales) {
    const key = movKey(grupo.clienteId, m.materialId)
    const puntos = buildPuntosForCombo(movData[key] || [], registroLookup.get(key))
    for (const p of puntos) {
      const entry = byDate.get(p.date) ?? { prices: [], tipo: p.tipo, usuario: p.usuario, notas: p.notas }
      entry.prices.push(p.precio)
      byDate.set(p.date, entry)
    }
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => compareDates(a, b))
    .map(([date, { prices, tipo, usuario, notas }]) => ({
      date,
      precio: prices.reduce((s, p) => s + p, 0) / prices.length,
      tipo,
      usuario,
      notas,
    }))
}

function clienteDelta(
  grupo: ClienteGrupo,
  movData: Record<string, Movimiento[]>,
  registroLookup: Map<string, Registro>,
): number | null {
  const trend = clienteAvgTrend(grupo, movData, registroLookup)
  if (trend.length < 2) return null
  const first = trend[0].precio
  const last = trend[trend.length - 1].precio
  if (!first) return null
  return ((last - first) / first) * 100
}

function maxPuntos(series: Serie[]) {
  return series.length ? Math.max(...series.map(s => s.puntos.length)) : 0
}

function resolveChartKind(series: Serie[], compareMode: boolean): ChartKind {
  if (series.length === 0) return 'line'
  if (maxPuntos(series) <= 1) return 'bars'
  if (compareMode) return 'index'
  return 'line'
}

function chartSubtitle(kind: ChartKind, compareMode: boolean) {
  if (kind === 'bars') {
    return compareMode
      ? 'Precio promedio actual por cliente'
      : 'Precio actual por material'
  }
  if (kind === 'index') {
    return 'Evolución relativa — índice 100 = primer precio (montos absolutos en las tarjetas)'
  }
  return compareMode
    ? 'Promedio de precio exworks MXN por fecha entre materiales'
    : 'Precio exworks MXN por material'
}

function lastPrecio(puntos: Punto[]) {
  const sorted = [...puntos].sort((a, b) => compareDates(a.date, b.date))
  return sorted.length ? sorted[sorted.length - 1].precio : null
}

function Sparkline({ puntos, color }: { puntos: Punto[]; color: string }) {
  if (puntos.length < 2) return null
  const sorted = [...puntos].sort((a, b) => compareDates(a.date, b.date))
  const prices = sorted.map(p => p.precio)
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  const range = max - min || 1
  const W = 120
  const H = 36
  const pts = sorted.map((p, i, arr) => {
    const x = (i / (arr.length - 1)) * W
    const y = H - ((p.precio - min) / range) * H
    return `${x},${y}`
  }).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: 120, height: 36 }}>
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" opacity={0.8} />
      <polygon points={`0,${H} ${pts} ${W},${H}`} fill={color} opacity={0.08} />
    </svg>
  )
}

interface TooltipData {
  x: number
  y: number
  svgW: number
  svgH: number
  serie: Serie
  punto: Punto
  delta: number | null
  precioAbs?: number
}

function MultiLineChart({ series }: { series: Serie[] }) {
  const [tooltip, setTooltip] = useState<TooltipData | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  const W = 900
  const H = 300
  const PAD = { top: 28, right: 32, bottom: 44, left: 88 }
  const chartW = W - PAD.left - PAD.right
  const chartH = H - PAD.top - PAD.bottom

  const allDates = [...new Set(series.flatMap(s => s.puntos.map(p => p.date)))].sort(compareDates)
  const allPrices = series.flatMap(s => s.puntos.map(p => p.precio))
  const minP = allPrices.length ? Math.min(...allPrices) : 0
  const maxP = allPrices.length ? Math.max(...allPrices) : 1
  const rangeP = maxP - minP || 1

  if (allDates.length === 0) {
    return (
      <p className="text-[13px] text-center py-12" style={{ color: 'var(--c-text-3)' }}>
        Sin datos de precio registrados aún
      </p>
    )
  }

  const xScale = (date: string) => {
    const idx = allDates.indexOf(date)
    const safeIdx = idx >= 0 ? idx : 0
    return PAD.left + (allDates.length === 1 ? chartW / 2 : (safeIdx / (allDates.length - 1)) * chartW)
  }
  const yScale = (price: number) => PAD.top + chartH - ((price - minP) / rangeP) * chartH

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(t => ({
    val: minP + t * rangeP,
    y: PAD.top + chartH - t * chartH,
  }))

  const xLabels = allDates.length <= 12
    ? allDates
    : allDates.filter((_, i) => i === 0 || i === allDates.length - 1 || i % Math.ceil(allDates.length / 8) === 0)

  return (
    <div style={{ position: 'relative' }}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
        onMouseLeave={() => setTooltip(null)}
      >
        {yTicks.map((t, i) => (
          <g key={i}>
            <line
              x1={PAD.left} x2={W - PAD.right} y1={t.y} y2={t.y}
              stroke="var(--c-border)" strokeWidth={0.6} strokeDasharray="4,4"
            />
            <text x={PAD.left - 10} y={t.y + 4} textAnchor="end" fontSize={9} fill="var(--c-text-3)" fontFamily="monospace">
              {fmtMXN(t.val)}
            </text>
          </g>
        ))}

        {xLabels.map(d => (
          <text
            key={d}
            x={xScale(d)}
            y={PAD.top + chartH + 16}
            textAnchor="middle"
            fontSize={8.5}
            fill="var(--c-text-3)"
            fontFamily="sans-serif"
          >
            {fmtDateShort(d)}
          </text>
        ))}

        {tooltip && (
          <line
            x1={tooltip.x} x2={tooltip.x} y1={PAD.top} y2={PAD.top + chartH}
            stroke="var(--c-accent)" strokeWidth={1} strokeDasharray="3,3" opacity={0.4}
          />
        )}

        {series.map(serie => {
          const sortedPuntos = [...serie.puntos].sort((a, b) => compareDates(a.date, b.date))
          const pts = sortedPuntos.map(p => ({ ...p, cx: xScale(p.date), cy: yScale(p.precio) }))
          const polyline = pts.map(p => `${p.cx},${p.cy}`).join(' ')
          return (
            <g key={serie.id}>
              {pts.length > 1 && (
                <polyline
                  points={polyline}
                  fill="none"
                  stroke={serie.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  opacity={0.75}
                />
              )}
              {pts.map((p, i) => {
                const prev = i > 0 ? pts[i - 1].precio : null
                const delta = prev != null && prev > 0 ? ((p.precio - prev) / prev) * 100 : null
                const isHov = tooltip?.serie === serie && tooltip?.punto?.date === p.date
                return (
                  <circle
                    key={`${serie.id}-${p.date}-${i}`}
                    cx={p.cx}
                    cy={p.cy}
                    r={isHov ? 6 : 4}
                    fill={serie.color}
                    stroke="var(--c-surface)"
                    strokeWidth={2}
                    style={{ cursor: 'pointer', transition: 'r 0.1s' }}
                    onMouseEnter={() => setTooltip({
                      x: p.cx,
                      y: p.cy,
                      svgW: W,
                      svgH: H,
                      serie,
                      punto: p,
                      delta,
                    })}
                  />
                )
              })}
            </g>
          )
        })}
      </svg>

      {tooltip && (() => {
        const pctX = (tooltip.x / tooltip.svgW) * 100
        const left = pctX > 68 ? undefined : `${pctX}%`
        const right = pctX > 68 ? `${100 - pctX}%` : undefined
        return (
          <div style={{
            position: 'absolute',
            top: `${(tooltip.y / tooltip.svgH) * 100 - 2}%`,
            left,
            right,
            transform: 'translateY(-100%)',
            background: 'var(--c-surface)',
            border: `1px solid ${tooltip.serie.color}40`,
            borderRadius: 10,
            padding: '10px 14px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
            minWidth: 210,
            pointerEvents: 'none',
            zIndex: 20,
          }}>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: tooltip.serie.color }} />
              <span className="text-[12px] font-semibold truncate" style={{ color: 'var(--c-text-1)' }}>
                {tooltip.serie.label}
              </span>
            </div>
            {tooltip.serie.sublabel && (
              <p className="text-[10px] font-mono mb-1 truncate" style={{ color: 'var(--c-text-3)' }}>
                {tooltip.serie.sublabel}
              </p>
            )}
            <div
              className="text-[16px] font-bold mb-1"
              style={{ color: 'var(--c-text-1)', fontFamily: 'Red Hat Display, sans-serif' }}
            >
              {fmtMXN(tooltip.precioAbs ?? tooltip.punto.precio)}
            </div>
            {tooltip.delta !== null && (
              <div
                className="text-[12px] font-semibold mb-1"
                style={{ color: tooltip.delta > 0 ? '#22c55e' : tooltip.delta < 0 ? '#ef4444' : 'var(--c-text-3)' }}
              >
                {tooltip.delta > 0 ? '▲ +' : tooltip.delta < 0 ? '▼ ' : ''}{tooltip.delta.toFixed(2)}% vs anterior
              </div>
            )}
            <div className="text-[11px]" style={{ color: 'var(--c-text-3)' }}>
              {fmtDateLong(tooltip.punto.date)} · {tooltip.punto.usuario}
            </div>
            {tooltip.punto.notas && (
              <div className="text-[11px] mt-1 pt-1" style={{ color: 'var(--c-text-2)', borderTop: '1px solid var(--c-border)' }}>
                {tooltip.punto.notas}
              </div>
            )}
          </div>
        )
      })()}
    </div>
  )
}

function IndexLineChart({ series }: { series: Serie[] }) {
  const [tooltip, setTooltip] = useState<TooltipData | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  const indexed = useMemo(() => series.map(s => {
    const sorted = [...s.puntos].sort((a, b) => compareDates(a.date, b.date))
    const base = sorted[0]?.precio
    if (!base) return { ...s, puntos: [] as Punto[] }
    return {
      ...s,
      puntos: sorted.map(p => ({
        ...p,
        precioAbs: p.precio,
        precio: (p.precio / base) * 100,
      })),
    }
  }), [series])

  const W = 900
  const H = 300
  const PAD = { top: 28, right: 32, bottom: 44, left: 72 }
  const chartW = W - PAD.left - PAD.right
  const chartH = H - PAD.top - PAD.bottom

  const allDates = [...new Set(indexed.flatMap(s => s.puntos.map(p => p.date)))].sort(compareDates)
  const allIdx = indexed.flatMap(s => s.puntos.map(p => p.precio))
  const minP = allIdx.length ? Math.min(...allIdx, 100) : 90
  const maxP = allIdx.length ? Math.max(...allIdx, 100) : 110
  const pad = (maxP - minP) * 0.12 || 5
  const minV = minP - pad
  const maxV = maxP + pad
  const rangeP = maxV - minV || 1

  if (allDates.length === 0) {
    return (
      <p className="text-[13px] text-center py-12" style={{ color: 'var(--c-text-3)' }}>
        Sin datos de precio registrados aún
      </p>
    )
  }

  const xScale = (date: string) => {
    const idx = allDates.indexOf(date)
    const safeIdx = idx >= 0 ? idx : 0
    return PAD.left + (allDates.length === 1 ? chartW / 2 : (safeIdx / (allDates.length - 1)) * chartW)
  }
  const yScale = (val: number) => PAD.top + chartH - ((val - minV) / rangeP) * chartH
  const baseY = yScale(100)

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(t => ({
    val: minV + t * rangeP,
    y: PAD.top + chartH - t * chartH,
  }))

  const xLabels = allDates.length <= 12
    ? allDates
    : allDates.filter((_, i) => i === 0 || i === allDates.length - 1 || i % Math.ceil(allDates.length / 8) === 0)

  return (
    <div style={{ position: 'relative' }}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
        onMouseLeave={() => setTooltip(null)}
      >
        {yTicks.map((t, i) => (
          <g key={i}>
            <line x1={PAD.left} x2={W - PAD.right} y1={t.y} y2={t.y}
              stroke="var(--c-border)" strokeWidth={0.6} strokeDasharray="4,4" />
            <text x={PAD.left - 8} y={t.y + 4} textAnchor="end" fontSize={9} fill="var(--c-text-3)" fontFamily="monospace">
              {t.val.toFixed(0)}
            </text>
          </g>
        ))}

        <line x1={PAD.left} x2={W - PAD.right} y1={baseY} y2={baseY}
          stroke="var(--c-accent)" strokeWidth={1} strokeDasharray="6,4" opacity={0.45} />
        <text x={W - PAD.right + 4} y={baseY + 3} fontSize={8} fill="var(--c-accent)">100</text>

        {xLabels.map(d => (
          <text key={d} x={xScale(d)} y={PAD.top + chartH + 16}
            textAnchor="middle" fontSize={8.5} fill="var(--c-text-3)">
            {fmtDateShort(d)}
          </text>
        ))}

        {indexed.map(serie => {
          const pts = serie.puntos.map(p => ({ ...p, cx: xScale(p.date), cy: yScale(p.precio) }))
          const polyline = pts.map(p => `${p.cx},${p.cy}`).join(' ')
          return (
            <g key={serie.id}>
              {pts.length > 1 && (
                <polyline points={polyline} fill="none" stroke={serie.color}
                  strokeWidth={2} strokeLinejoin="round" opacity={0.8} />
              )}
              {pts.map((p, i) => {
                const prev = i > 0 ? pts[i - 1].precioAbs ?? pts[i - 1].precio : null
                const cur = p.precioAbs ?? p.precio
                const delta = prev != null && prev > 0 ? ((cur - prev) / prev) * 100 : null
                return (
                  <circle key={`${serie.id}-${p.date}-${i}`} cx={p.cx} cy={p.cy} r={4}
                    fill={serie.color} stroke="var(--c-surface)" strokeWidth={2}
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={() => setTooltip({
                      x: p.cx, y: p.cy, svgW: W, svgH: H,
                      serie, punto: p, delta, precioAbs: p.precioAbs ?? p.precio,
                    })} />
                )
              })}
            </g>
          )
        })}
      </svg>

      {tooltip && (
        <div style={{
          position: 'absolute',
          left: Math.min(tooltip.x + 12, W - 220),
          top: Math.max(8, tooltip.y - 56),
          background: 'var(--c-surface)',
          border: `1px solid ${tooltip.serie.color}40`,
          borderRadius: 10, padding: '10px 14px',
          boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
          minWidth: 200, pointerEvents: 'none', zIndex: 20,
        }}>
          <p className="text-[12px] font-semibold truncate mb-1" style={{ color: tooltip.serie.color }}>
            {tooltip.serie.label}
          </p>
          <p className="text-[16px] font-bold" style={{ color: 'var(--c-text-1)', fontFamily: 'Red Hat Display, sans-serif' }}>
            {fmtMXN(tooltip.precioAbs ?? tooltip.punto.precio)}
          </p>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
            Índice {tooltip.punto.precio.toFixed(1)} · {fmtDateLong(tooltip.punto.date)}
          </p>
          {tooltip.delta != null && (
            <p className="text-[11px] font-semibold mt-1"
              style={{ color: tooltip.delta > 0 ? '#22c55e' : tooltip.delta < 0 ? '#ef4444' : 'var(--c-text-3)' }}>
              {tooltip.delta > 0 ? '▲' : '▼'}{Math.abs(tooltip.delta).toFixed(1)}% vs anterior
            </p>
          )}
        </div>
      )}
    </div>
  )
}

function BarCompareChart({ series }: { series: Serie[] }) {
  const rows = useMemo(() =>
    series
      .map(s => ({ ...s, valor: lastPrecio(s.puntos) }))
      .filter((s): s is Serie & { valor: number } => s.valor != null)
      .sort((a, b) => b.valor - a.valor),
  [series])

  if (rows.length === 0) {
    return (
      <p className="text-[13px] text-center py-12" style={{ color: 'var(--c-text-3)' }}>
        Sin datos de precio registrados aún
      </p>
    )
  }

  const maxVal = Math.max(...rows.map(r => r.valor))

  return (
    <div className="flex flex-col gap-3 py-2">
      {rows.map(row => {
        const pct = maxVal > 0 ? (row.valor / maxVal) * 100 : 0
        const sorted = [...row.puntos].sort((a, b) => compareDates(a.date, b.date))
        const first = sorted[0]?.precio
        const delta = first && row.valor > 0 && first > 0 ? ((row.valor - first) / first) * 100 : null
        return (
          <div key={row.id} className="grid items-center gap-3" style={{ gridTemplateColumns: 'minmax(0, 1fr) 1fr auto' }}>
            <div className="min-w-0">
              <p className="text-[12px] font-semibold truncate" style={{ color: 'var(--c-text-1)' }}>
                {row.label}
              </p>
              {row.sublabel && (
                <p className="text-[10px] font-mono truncate mt-0.5" style={{ color: 'var(--c-text-3)' }}>
                  {row.sublabel}
                </p>
              )}
            </div>
            <div className="h-7 rounded-md overflow-hidden" style={{ background: 'var(--c-border)', opacity: 0.35 }}>
              <div
                className="h-full rounded-md transition-all duration-500"
                style={{ width: `${Math.max(pct, 4)}%`, background: row.color, opacity: 0.85 }}
              />
            </div>
            <div className="text-right shrink-0 min-w-[88px]">
              <p className="text-[13px] font-bold tabular-nums" style={{ color: 'var(--c-text-1)', fontFamily: 'Red Hat Display, sans-serif' }}>
                {fmtMXN(row.valor)}
              </p>
              {delta != null && sorted.length > 1 && (
                <p className="text-[10px] font-semibold tabular-nums"
                  style={{ color: delta > 0 ? '#22c55e' : delta < 0 ? '#ef4444' : 'var(--c-text-3)' }}>
                  {delta > 0 ? '▲' : '▼'}{Math.abs(delta).toFixed(1)}%
                </p>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function TrendChart({ series, compareMode }: { series: Serie[]; compareMode: boolean }) {
  const kind = resolveChartKind(series, compareMode)
  if (kind === 'bars') return <BarCompareChart series={series} />
  if (kind === 'index') return <IndexLineChart series={series} />
  return <MultiLineChart series={series} />
}

export default function TendenciasView({
  registros,
  initialClienteIds = [],
}: {
  registros: Registro[]
  initialClienteIds?: string[]
}) {
  const navigate = useNavigate()
  const [movData, setMovData] = useState<Record<string, Movimiento[]>>({})
  const [selectedClientes, setSelectedClientes] = useState<string[]>(() =>
    initialClienteIds.length > 0 ? initialClienteIds.slice(0, MAX_COMPARE) : [],
  )
  const [busqueda, setBusqueda] = useState('')
  const movDataRef = useRef(movData)
  const pendingRef = useRef(new Set<string>())
  movDataRef.current = movData

  const registroLookup = useMemo(() => {
    const map = new Map<string, Registro>()
    for (const r of registros) {
      if (r.fk_cliente == null || r.fk_material == null) continue
      map.set(movKey(r.fk_cliente, r.fk_material), r)
    }
    return map
  }, [registros])

  const byCliente = useMemo(() => {
    const map: Record<string, ClienteGrupo> = {}
    for (const r of registros) {
      const key = String(r.fk_cliente)
      if (!map[key]) {
        map[key] = { clienteId: r.fk_cliente, cliente: r.cliente, materiales: [] }
      }
      if (!map[key].materiales.find(m => m.materialId === r.fk_material)) {
        map[key].materiales.push({
          materialId: r.fk_material,
          material: r.material,
          material_codigo: r.material_codigo,
        })
      }
    }
    return Object.values(map).sort((a, b) => a.cliente.localeCompare(b.cliente))
  }, [registros])

  const clientesFiltrados = useMemo(() => {
    const q = normalizeSearch(busqueda)
    if (!q) return byCliente
    return byCliente.filter(c => normalizeSearch(c.cliente).includes(q))
  }, [byCliente, busqueda])

  const selectedGrupos = useMemo(
    () => selectedClientes
      .map(id => byCliente.find(c => String(c.clienteId) === id))
      .filter((g): g is ClienteGrupo => g != null),
    [byCliente, selectedClientes],
  )

  const compareMode = selectedGrupos.length > 1

  useEffect(() => {
    for (const clienteId of selectedClientes) {
      const grupo = byCliente.find(c => String(c.clienteId) === clienteId)
      if (!grupo) continue

      for (const { materialId } of grupo.materiales) {
        const key = movKey(grupo.clienteId, materialId)
        if (movDataRef.current[key] !== undefined || pendingRef.current.has(key)) continue

        pendingRef.current.add(key)
        api.get('/tabla-general/movimientos/por-cliente-material', {
          params: { fk_cliente: grupo.clienteId, fk_material: materialId },
        }).then(res => {
          const rows = Array.isArray(res.data) ? res.data : []
          setMovData(prev => ({ ...prev, [key]: rows }))
        }).catch(() => {
          setMovData(prev => ({ ...prev, [key]: [] }))
        }).finally(() => {
          pendingRef.current.delete(key)
        })
      }
    }
  }, [selectedClientes, byCliente])

  const series: Serie[] = useMemo(() => {
    if (selectedGrupos.length === 0) return []

    if (compareMode) {
      return selectedGrupos.map((grupo, i) => ({
        id: String(grupo.clienteId),
        label: grupo.cliente,
        color: PALETTE[i % PALETTE.length],
        puntos: clienteAvgTrend(grupo, movData, registroLookup),
      })).filter(s => s.puntos.length > 0)
    }

    const grupo = selectedGrupos[0]
    return grupo.materiales.map((m, i) => {
      const key = movKey(grupo.clienteId, m.materialId)
      return {
        id: String(m.materialId),
        label: m.material,
        sublabel: m.material_codigo || undefined,
        color: PALETTE[i % PALETTE.length],
        puntos: buildPuntosForCombo(movData[key] || [], registroLookup.get(key)),
      }
    }).filter(s => s.puntos.length > 0)
  }, [selectedGrupos, compareMode, movData, registroLookup])

  const isLoadingAny = selectedGrupos.some(grupo =>
    grupo.materiales.some(m => movData[movKey(grupo.clienteId, m.materialId)] === undefined),
  )

  const toggleCliente = (clienteId: string) => {
    setSelectedClientes(prev => {
      if (prev.includes(clienteId)) {
        return prev.filter(id => id !== clienteId)
      }
      if (prev.length >= MAX_COMPARE) return prev
      return [...prev, clienteId]
    })
  }

  const cardStyle = { background: 'var(--c-surface)', border: '1px solid var(--c-border)' }

  if (registros.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3">
        <p className="text-[15px] font-semibold" style={{ color: 'var(--c-text-1)' }}>Sin combinaciones</p>
        <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>Crea combinaciones de precio para ver tendencias</p>
      </div>
    )
  }

  const primaryGrupo = selectedGrupos[0]
  const chartKind = resolveChartKind(series, compareMode)

  return (
    <div className="flex gap-4 h-full tendencias-layout">
      <div className="rounded-xl overflow-hidden shrink-0 tendencias-sidebar flex flex-col" style={{ ...cardStyle, width: 280 }}>
        <div className="px-3 py-3 flex flex-col gap-2.5" style={{ borderBottom: '1px solid var(--c-border)' }}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'var(--c-text-3)' }}>
              Clientes · {clientesFiltrados.length}
            </p>
            {selectedClientes.length > 1 && (
              <button
                type="button"
                onClick={() => setSelectedClientes([selectedClientes[0]])}
                className="text-[10px] font-semibold"
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-accent)' }}
              >
                Solo uno
              </button>
            )}
          </div>
          <ToolbarSearch
            value={busqueda}
            onChange={setBusqueda}
            placeholder="Buscar cliente…"
          />
          <p className="text-[10px] leading-snug" style={{ color: 'var(--c-text-3)' }}>
            Selecciona hasta {MAX_COMPARE} clientes para comparar tendencias
          </p>
        </div>

        <div className="flex-1 overflow-y-auto" style={{ maxHeight: 520 }}>
          {clientesFiltrados.length === 0 ? (
            <p className="text-[12px] text-center py-8 px-4" style={{ color: 'var(--c-text-3)' }}>
              Sin coincidencias para “{busqueda}”
            </p>
          ) : clientesFiltrados.map(grupo => {
            const id = String(grupo.clienteId)
            const isSelected = selectedClientes.includes(id)
            const trend = clienteDelta(grupo, movData, registroLookup)
            const disabled = !isSelected && selectedClientes.length >= MAX_COMPARE

            return (
              <button
                key={grupo.clienteId}
                type="button"
                onClick={() => !disabled && toggleCliente(id)}
                disabled={disabled}
                className="w-full text-left px-3 py-3 transition-colors"
                style={{
                  background: isSelected ? 'rgba(0,174,142,0.08)' : 'transparent',
                  borderLeft: `3px solid ${isSelected ? 'var(--c-accent)' : 'transparent'}`,
                  borderBottom: '1px solid var(--c-border)',
                  cursor: disabled ? 'not-allowed' : 'pointer',
                  opacity: disabled ? 0.45 : 1,
                }}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className="flex items-center justify-center w-4 h-4 rounded shrink-0 mt-0.5"
                    style={{
                      background: isSelected ? 'var(--c-accent)' : 'transparent',
                      border: `1.5px solid ${isSelected ? 'var(--c-accent)' : 'var(--c-border-2)'}`,
                    }}
                  >
                    {isSelected && <Check size={10} color="#fff" strokeWidth={3} />}
                  </span>
                  <div className="flex items-start justify-between gap-2 min-w-0 flex-1">
                    <div className="min-w-0">
                      <p
                        className="text-[12px] font-semibold truncate"
                        style={{ color: isSelected ? 'var(--c-accent)' : 'var(--c-text-1)' }}
                      >
                        {grupo.cliente}
                      </p>
                      <p className="text-[10px] mt-1" style={{ color: 'var(--c-text-3)' }}>
                        {grupo.materiales.length} material{grupo.materiales.length !== 1 ? 'es' : ''}
                      </p>
                    </div>
                    {trend !== null && (
                      <span
                        className="text-[10px] font-bold shrink-0 mt-0.5"
                        style={{ color: trend > 0 ? '#22c55e' : trend < 0 ? '#ef4444' : 'var(--c-text-3)' }}
                      >
                        {trend > 0 ? '▲' : trend < 0 ? '▼' : '—'}{Math.abs(trend).toFixed(1)}%
                      </span>
                    )}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex-1 flex flex-col gap-4 min-w-0">
        {selectedGrupos.length === 0 ? (
          <div
            className="flex-1 rounded-xl flex flex-col items-center justify-center gap-3 px-6 py-16 text-center"
            style={cardStyle}
          >
            <div
              className="flex items-center justify-center w-14 h-14 rounded-2xl"
              style={{ background: 'rgba(0,174,142,0.08)', color: 'var(--c-accent)' }}
            >
              <LineChart size={28} strokeWidth={1.75} />
            </div>
            <p
              className="text-[15px] font-bold"
              style={{ color: 'var(--c-text-1)', fontFamily: 'Red Hat Display, sans-serif' }}
            >
              Selecciona clientes para comparar
            </p>
            <p className="text-[13px] max-w-sm leading-relaxed" style={{ color: 'var(--c-text-3)' }}>
              Elige uno o varios clientes de la lista para ver la evolución de precios por material o comparar tendencias entre clientes.
            </p>
          </div>
        ) : primaryGrupo && (
          <>
            <div className="rounded-xl p-5" style={cardStyle}>
              <div className="flex items-start justify-between gap-3 mb-4 flex-wrap">
                <div className="min-w-0">
                  <p
                    className="text-[15px] font-bold truncate"
                    style={{ color: 'var(--c-text-1)', fontFamily: 'Red Hat Display, sans-serif' }}
                  >
                    {compareMode
                      ? `Comparando ${selectedGrupos.length} clientes`
                      : primaryGrupo.cliente}
                  </p>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
                    {chartSubtitle(chartKind, compareMode)}
                  </p>
                </div>
                {!compareMode && primaryGrupo.materiales[0] && (
                  <button
                    type="button"
                    onClick={() => navigate(
                      `/precios/movimientos?clienteId=${primaryGrupo.clienteId}`
                      + `&materialId=${primaryGrupo.materiales[0].materialId}`
                      + `&clienteNombre=${encodeURIComponent(primaryGrupo.cliente)}`
                      + `&materialNombre=${encodeURIComponent(primaryGrupo.materiales[0].material)}`,
                    )}
                    className="flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1.5 rounded-lg shrink-0"
                    style={{
                      background: 'rgba(0,174,142,0.1)',
                      color: 'var(--c-accent)',
                      border: '1px solid rgba(0,174,142,0.2)',
                      cursor: 'pointer',
                    }}
                  >
                    <ArrowUpRight size={12} /> Ver detalle
                  </button>
                )}
              </div>

              {compareMode && (
                <div className="flex flex-wrap items-center gap-1.5 mb-4">
                  {selectedGrupos.map((grupo, i) => (
                    <button
                      key={grupo.clienteId}
                      type="button"
                      onClick={() => toggleCliente(String(grupo.clienteId))}
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-1 rounded-lg max-w-[220px]"
                      style={{
                        background: `${PALETTE[i % PALETTE.length]}18`,
                        color: PALETTE[i % PALETTE.length],
                        border: `1px solid ${PALETTE[i % PALETTE.length]}40`,
                        cursor: 'pointer',
                      }}
                    >
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: PALETTE[i % PALETTE.length] }} />
                      <span className="truncate">{grupo.cliente}</span>
                      <X size={10} className="shrink-0 opacity-70" />
                    </button>
                  ))}
                </div>
              )}

              {(isLoadingAny && series.length === 0) ? (
                <div className="flex items-center justify-center py-16">
                  <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>Cargando datos…</p>
                </div>
              ) : (
                <TrendChart series={series} compareMode={compareMode} />
              )}
            </div>

            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
              {series.map(s => {
                const sorted = [...s.puntos].sort((a, b) => compareDates(a.date, b.date))
                const prices = sorted.map(p => p.precio)
                const last = prices.length ? prices[prices.length - 1] : null
                const first = prices.length ? prices[0] : null
                const delta = first && last && first > 0 ? ((last - first) / first) * 100 : null
                return (
                  <div
                    key={s.id}
                    className="rounded-xl p-4"
                    style={{ ...cardStyle, borderLeft: `3px solid ${s.color}` }}
                  >
                    <div className="flex items-start justify-between gap-1 mb-2">
                      <div className="min-w-0">
                        <p className="text-[12px] font-semibold leading-tight truncate" style={{ color: 'var(--c-text-1)' }}>
                          {s.label}
                        </p>
                        {!compareMode && s.sublabel && (
                          <p className="text-[10px] font-mono mt-0.5 truncate" style={{ color: 'var(--c-text-3)' }}>
                            {s.sublabel}
                          </p>
                        )}
                      </div>
                      {delta !== null && (
                        <span
                          className="text-[10px] font-bold shrink-0"
                          style={{ color: delta > 0 ? '#22c55e' : delta < 0 ? '#ef4444' : 'var(--c-text-3)' }}
                        >
                          {delta > 0 ? '▲' : '▼'}{Math.abs(delta).toFixed(1)}%
                        </span>
                      )}
                    </div>
                    {last != null && (
                      <p
                        className="text-[15px] font-bold mb-1"
                        style={{ color: 'var(--c-text-1)', fontFamily: 'Red Hat Display, sans-serif' }}
                      >
                        {fmtMXN(last)}
                      </p>
                    )}
                    <div className="flex items-center justify-between">
                      <p className="text-[10px]" style={{ color: 'var(--c-text-3)' }}>
                        {s.puntos.length} evento{s.puntos.length !== 1 ? 's' : ''}
                      </p>
                      <Sparkline puntos={s.puntos} color={s.color} />
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
