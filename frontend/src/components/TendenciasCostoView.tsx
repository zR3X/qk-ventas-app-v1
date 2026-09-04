import { useEffect, useState, useMemo, useRef } from 'react'
import { Check, LineChart, X } from 'lucide-react'
import ToolbarSearch from './ToolbarSearch'
import api from '../services/api'

interface PuntoCosto {
  periodo: string
  costo_variable: number | null
  costo_total: number | null
  llave_sap: string
}

interface PlantaSerie {
  planta_raw: string
  puntos: PuntoCosto[]
}

interface MaterialGrupo {
  material_raw: string
  material_descripcion: string
  plantas: PlantaSerie[]
}

type Metric = 'costo_variable' | 'costo_total'

interface Serie {
  id: string
  label: string
  color: string
  puntos: { periodo: string; costo: number }[]
}

const PALETTE = [
  '#00ae8e', '#f59e0b', '#22c55e', '#ef4444', '#06b6d4', '#a855f7',
  '#f97316', '#10b981', '#3b82f6', '#ec4899', '#84cc16', '#14b8a6',
]

const MAX_COMPARE = 6

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

function periodoSortKey(periodo: string): number {
  const [mes, anio] = periodo.split(' ')
  const m = MESES.indexOf(mes)
  const y = parseInt(anio, 10) || 0
  return y * 12 + (m >= 0 ? m : 0)
}

function comparePeriodos(a: string, b: string) {
  return periodoSortKey(a) - periodoSortKey(b)
}

const fmtMXN = (v: number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 }).format(v)

function normalizeSearch(value: string) {
  return value.trim().toLowerCase()
}

function materialTrend(
  grupo: MaterialGrupo,
  metric: Metric,
): { periodo: string; costo: number }[] {
  const byPeriodo = new Map<string, number[]>()
  for (const pl of grupo.plantas) {
    for (const p of pl.puntos) {
      const costo = metric === 'costo_variable' ? p.costo_variable : p.costo_total
      if (costo == null) continue
      const arr = byPeriodo.get(p.periodo) ?? []
      arr.push(costo)
      byPeriodo.set(p.periodo, arr)
    }
  }
  return [...byPeriodo.entries()]
    .sort(([a], [b]) => comparePeriodos(a, b))
    .map(([periodo, costs]) => ({
      periodo,
      costo: costs.reduce((s, c) => s + c, 0) / costs.length,
    }))
}

function materialDelta(grupo: MaterialGrupo, metric: Metric): number | null {
  const trend = materialTrend(grupo, metric)
  if (trend.length < 2) return null
  const first = trend[0].costo
  const last = trend[trend.length - 1].costo
  if (!first) return null
  return ((last - first) / first) * 100
}

function Sparkline({ puntos, color }: { puntos: Serie['puntos']; color: string }) {
  if (puntos.length < 2) return null
  const costs = puntos.map(p => p.costo)
  const min = Math.min(...costs)
  const max = Math.max(...costs)
  const range = max - min || 1
  const W = 120
  const H = 36
  const pts = puntos.map((p, i, arr) => {
    const x = (i / (arr.length - 1)) * W
    const y = H - ((p.costo - min) / range) * H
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
  punto: Serie['puntos'][number]
  delta: number | null
}

function MultiLineChart({ series }: { series: Serie[] }) {
  const [tooltip, setTooltip] = useState<TooltipData | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  const W = 900
  const H = 300
  const PAD = { top: 28, right: 32, bottom: 44, left: 88 }
  const chartW = W - PAD.left - PAD.right
  const chartH = H - PAD.top - PAD.bottom

  const allPeriodos = [...new Set(series.flatMap(s => s.puntos.map(p => p.periodo)))].sort(comparePeriodos)
  const allCosts = series.flatMap(s => s.puntos.map(p => p.costo))
  const minP = allCosts.length ? Math.min(...allCosts) : 0
  const maxP = allCosts.length ? Math.max(...allCosts) : 1
  const rangeP = maxP - minP || 1

  if (allPeriodos.length === 0) {
    return (
      <p className="text-[13px] text-center py-12" style={{ color: 'var(--c-text-3)' }}>
        Sin datos de costo registrados aún
      </p>
    )
  }

  const xScale = (periodo: string) => {
    const idx = allPeriodos.indexOf(periodo)
    return PAD.left + (allPeriodos.length === 1 ? chartW / 2 : (idx / (allPeriodos.length - 1)) * chartW)
  }
  const yScale = (costo: number) => PAD.top + chartH - ((costo - minP) / rangeP) * chartH

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(t => ({
    val: minP + t * rangeP,
    y: PAD.top + chartH - t * chartH,
  }))

  const xLabels = allPeriodos.length <= 12
    ? allPeriodos
    : allPeriodos.filter((_, i) => i === 0 || i === allPeriodos.length - 1 || i % Math.ceil(allPeriodos.length / 8) === 0)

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
              stroke="var(--c-border)" strokeWidth={0.8} strokeDasharray="3,3"
            />
            <text x={PAD.left - 8} y={t.y + 4} textAnchor="end" fontSize={9} fill="var(--c-text-3)" fontFamily="monospace">
              {fmtMXN(t.val)}
            </text>
          </g>
        ))}

        {xLabels.map(p => (
          <text
            key={p}
            x={xScale(p)}
            y={H - 12}
            textAnchor="middle"
            fontSize={9}
            fill="var(--c-text-3)"
          >
            {p}
          </text>
        ))}

        {series.map(s => {
          const sortedPuntos = [...s.puntos].sort((a, b) => comparePeriodos(a.periodo, b.periodo))
          const pts = sortedPuntos
            .map(p => `${xScale(p.periodo)},${yScale(p.costo)}`)
            .join(' ')
          return (
            <g key={s.id}>
              {sortedPuntos.length > 1 && (
                <polyline
                  points={pts}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  opacity={0.85}
                />
              )}
              {sortedPuntos.map((p, i) => {
                const prev = i > 0 ? sortedPuntos[i - 1].costo : null
                const delta = prev != null && prev !== 0 ? ((p.costo - prev) / prev) * 100 : null
                return (
                  <circle
                    key={`${s.id}-${p.periodo}`}
                    cx={xScale(p.periodo)}
                    cy={yScale(p.costo)}
                    r={4}
                    fill={s.color}
                    stroke="var(--c-surface)"
                    strokeWidth={1.5}
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={e => {
                      const svg = svgRef.current
                      if (!svg) return
                      const rect = svg.getBoundingClientRect()
                      setTooltip({
                        x: e.clientX - rect.left,
                        y: e.clientY - rect.top,
                        svgW: rect.width,
                        svgH: rect.height,
                        serie: s,
                        punto: p,
                        delta,
                      })
                    }}
                  />
                )
              })}
            </g>
          )
        })}
      </svg>

      {tooltip && (
        <div
          className="pointer-events-none absolute rounded-lg px-3 py-2 text-[11px]"
          style={{
            left: Math.min(tooltip.x + 12, tooltip.svgW - 200),
            top: Math.max(8, tooltip.y - 56),
            background: 'var(--c-surface)',
            border: '1px solid var(--c-border)',
            boxShadow: '0 8px 24px rgba(0,0,0,0.14)',
            color: 'var(--c-text-1)',
            zIndex: 20,
            maxWidth: 190,
          }}
        >
          <p className="font-semibold truncate" style={{ color: tooltip.serie.color }}>{tooltip.serie.label}</p>
          <p className="mt-0.5">{tooltip.punto.periodo}</p>
          <p className="font-bold mt-0.5" style={{ fontFamily: 'Red Hat Display, sans-serif' }}>
            {fmtMXN(tooltip.punto.costo)}
          </p>
          {tooltip.delta != null && (
            <p style={{ color: tooltip.delta > 0 ? '#ef4444' : tooltip.delta < 0 ? '#22c55e' : 'var(--c-text-3)' }}>
              {tooltip.delta > 0 ? '▲' : '▼'}{Math.abs(tooltip.delta).toFixed(1)}% vs periodo ant.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export default function TendenciasCostoView() {
  const [materiales, setMateriales] = useState<MaterialGrupo[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedMaterials, setSelectedMaterials] = useState<string[]>([])
  const [busqueda, setBusqueda] = useState('')
  const [metric, setMetric] = useState<Metric>('costo_variable')

  useEffect(() => {
    setLoading(true)
    api.get('/simulacion/tendencias')
      .then(res => {
        const list = (res.data?.materiales || []) as MaterialGrupo[]
        setMateriales(list)
      })
      .catch(() => setMateriales([]))
      .finally(() => setLoading(false))
  }, [])

  const materialesFiltrados = useMemo(() => {
    const q = normalizeSearch(busqueda)
    if (!q) return materiales
    return materiales.filter(m =>
      normalizeSearch(m.material_raw).includes(q)
      || normalizeSearch(m.material_descripcion).includes(q),
    )
  }, [materiales, busqueda])

  const selectedGrupos = useMemo(
    () => selectedMaterials
      .map(id => materiales.find(m => m.material_raw === id))
      .filter((g): g is MaterialGrupo => g != null),
    [materiales, selectedMaterials],
  )

  const compareMode = selectedGrupos.length > 1

  const series: Serie[] = useMemo(() => {
    if (selectedGrupos.length === 0) return []

    if (compareMode) {
      return selectedGrupos.map((grupo, i) => ({
        id: grupo.material_raw,
        label: grupo.material_descripcion || grupo.material_raw,
        color: PALETTE[i % PALETTE.length],
        puntos: materialTrend(grupo, metric),
      })).filter(s => s.puntos.length > 0)
    }

    const grupo = selectedGrupos[0]
    return grupo.plantas.map((pl, i) => ({
      id: `${grupo.material_raw}-${pl.planta_raw}`,
      label: `Planta ${pl.planta_raw}`,
      color: PALETTE[i % PALETTE.length],
      puntos: pl.puntos
        .map(p => {
          const costo = metric === 'costo_variable' ? p.costo_variable : p.costo_total
          if (costo == null) return null
          return { periodo: p.periodo, costo }
        })
        .filter((p): p is { periodo: string; costo: number } => p != null)
        .sort((a, b) => comparePeriodos(a.periodo, b.periodo)),
    })).filter(s => s.puntos.length > 0)
  }, [selectedGrupos, compareMode, metric])

  const toggleMaterial = (materialRaw: string) => {
    setSelectedMaterials(prev => {
      if (prev.includes(materialRaw)) {
        return prev.filter(id => id !== materialRaw)
      }
      if (prev.length >= MAX_COMPARE) return prev
      return [...prev, materialRaw]
    })
  }

  const cardStyle = { background: 'var(--c-surface)', border: '1px solid var(--c-border)' }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>Cargando tendencias de costo…</p>
      </div>
    )
  }

  if (materiales.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3">
        <p className="text-[15px] font-semibold" style={{ color: 'var(--c-text-1)' }}>Sin datos de simulación</p>
        <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>
          Carga archivos de simulación para ver la evolución de costos
        </p>
      </div>
    )
  }

  const primaryGrupo = selectedGrupos[0]

  return (
    <div className="flex gap-4 h-full tendencias-layout">
      <div className="rounded-xl overflow-hidden shrink-0 tendencias-sidebar flex flex-col" style={{ ...cardStyle, width: 280 }}>
        <div className="px-3 py-3 flex flex-col gap-2.5" style={{ borderBottom: '1px solid var(--c-border)' }}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'var(--c-text-3)' }}>
              Materiales · {materialesFiltrados.length}
            </p>
            {selectedMaterials.length > 1 && (
              <button
                type="button"
                onClick={() => setSelectedMaterials([selectedMaterials[0]])}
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
            placeholder="Buscar material o código…"
          />
          <p className="text-[10px] leading-snug" style={{ color: 'var(--c-text-3)' }}>
            Selecciona hasta {MAX_COMPARE} materiales para comparar tendencias
          </p>
        </div>

        <div className="flex-1 overflow-y-auto" style={{ maxHeight: 480 }}>
          {materialesFiltrados.length === 0 ? (
            <p className="text-[12px] text-center py-8 px-4" style={{ color: 'var(--c-text-3)' }}>
              Sin coincidencias para “{busqueda}”
            </p>
          ) : materialesFiltrados.map(grupo => {
            const isSelected = selectedMaterials.includes(grupo.material_raw)
            const trend = materialDelta(grupo, metric)
            const disabled = !isSelected && selectedMaterials.length >= MAX_COMPARE

            return (
              <button
                key={grupo.material_raw}
                type="button"
                onClick={() => !disabled && toggleMaterial(grupo.material_raw)}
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
                    className="flex items-center justify-center w-4 h-4 rounded flex-shrink-0 mt-0.5"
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
                        {grupo.material_descripcion}
                      </p>
                      <p className="text-[10px] font-mono mt-0.5" style={{ color: 'var(--c-text-3)' }}>
                        {grupo.material_raw}
                      </p>
                      <p className="text-[10px] mt-1" style={{ color: 'var(--c-text-3)' }}>
                        {grupo.plantas.length} planta{grupo.plantas.length !== 1 ? 's' : ''}
                      </p>
                    </div>
                    {trend !== null && (
                      <span
                        className="text-[10px] font-bold shrink-0 mt-0.5"
                        style={{ color: trend > 0 ? '#ef4444' : trend < 0 ? '#22c55e' : 'var(--c-text-3)' }}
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
              Selecciona materiales para comparar
            </p>
            <p className="text-[13px] max-w-sm leading-relaxed" style={{ color: 'var(--c-text-3)' }}>
              Elige uno o varios materiales de la lista para ver la evolución de costos y comparar tendencias entre ellos.
            </p>
          </div>
        ) : primaryGrupo && (
          <>
            <div className="rounded-xl p-5" style={cardStyle}>
              <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
                <div className="min-w-0">
                  <p
                    className="text-[15px] font-bold truncate"
                    style={{ color: 'var(--c-text-1)', fontFamily: 'Red Hat Display, sans-serif' }}
                  >
                    {compareMode
                      ? `Comparando ${selectedGrupos.length} materiales`
                      : primaryGrupo.material_descripcion}
                  </p>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
                    {compareMode
                      ? 'Promedio de costo por periodo entre plantas'
                      : `${primaryGrupo.material_raw} · Costo por planta (simulación)`}
                  </p>
                </div>
                <div
                  className="flex rounded-lg overflow-hidden flex-shrink-0"
                  style={{ border: '1px solid var(--c-border)' }}
                >
                  {([
                    { key: 'costo_variable' as const, label: 'Variable' },
                    { key: 'costo_total' as const, label: 'Total' },
                  ]).map(tab => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setMetric(tab.key)}
                      className="px-3 py-1.5 text-[11px] font-semibold transition-colors"
                      style={{
                        background: metric === tab.key ? 'var(--c-accent)' : 'transparent',
                        color: metric === tab.key ? '#fff' : 'var(--c-text-3)',
                        border: 'none',
                        cursor: 'pointer',
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {compareMode && (
                <div className="flex flex-wrap items-center gap-1.5 mb-4">
                  {selectedGrupos.map((grupo, i) => (
                    <button
                      key={grupo.material_raw}
                      type="button"
                      onClick={() => toggleMaterial(grupo.material_raw)}
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-1 rounded-lg max-w-[220px]"
                      style={{
                        background: `${PALETTE[i % PALETTE.length]}18`,
                        color: PALETTE[i % PALETTE.length],
                        border: `1px solid ${PALETTE[i % PALETTE.length]}40`,
                        cursor: 'pointer',
                      }}
                    >
                      <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: PALETTE[i % PALETTE.length] }} />
                      <span className="truncate">{grupo.material_descripcion}</span>
                      <X size={10} className="flex-shrink-0 opacity-70" />
                    </button>
                  ))}
                </div>
              )}

              <MultiLineChart series={series} />
            </div>

            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
              {compareMode
                ? series.map(s => {
                  const costs = s.puntos.map(p => p.costo)
                  const last = costs.length ? costs[costs.length - 1] : null
                  const first = costs.length ? costs[0] : null
                  const delta = first && last && first > 0 ? ((last - first) / first) * 100 : null
                  const grupo = selectedGrupos.find(g => g.material_raw === s.id)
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
                          {grupo && (
                            <p className="text-[10px] font-mono mt-0.5 truncate" style={{ color: 'var(--c-text-3)' }}>
                              {grupo.material_raw}
                            </p>
                          )}
                        </div>
                        {delta !== null && (
                          <span
                            className="text-[10px] font-bold shrink-0"
                            style={{ color: delta > 0 ? '#ef4444' : delta < 0 ? '#22c55e' : 'var(--c-text-3)' }}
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
                          {s.puntos.length} periodo{s.puntos.length !== 1 ? 's' : ''}
                        </p>
                        <Sparkline puntos={s.puntos} color={s.color} />
                      </div>
                    </div>
                  )
                })
                : series.map(s => {
                  const costs = s.puntos.map(p => p.costo)
                  const last = costs.length ? costs[costs.length - 1] : null
                  const first = costs.length ? costs[0] : null
                  const delta = first && last && first > 0 ? ((last - first) / first) * 100 : null
                  return (
                    <div
                      key={s.id}
                      className="rounded-xl p-4"
                      style={{ ...cardStyle, borderLeft: `3px solid ${s.color}` }}
                    >
                      <div className="flex items-start justify-between gap-1 mb-2">
                        <p className="text-[12px] font-semibold leading-tight" style={{ color: 'var(--c-text-1)' }}>
                          {s.label}
                        </p>
                        {delta !== null && (
                          <span
                            className="text-[10px] font-bold shrink-0"
                            style={{ color: delta > 0 ? '#ef4444' : delta < 0 ? '#22c55e' : 'var(--c-text-3)' }}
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
                          {s.puntos.length} periodo{s.puntos.length !== 1 ? 's' : ''}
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
