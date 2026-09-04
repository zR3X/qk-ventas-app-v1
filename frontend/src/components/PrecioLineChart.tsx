interface DataPoint {
  date: string
  precio_exworks_mxn: number | null
  tipo: string
  notas: string | null
  usuario: string
  fk_tabla_general: number
}

const TIPO_CONFIG: Record<string, { color: string; label: string }> = {
  creacion:     { color: '#00ae8e', label: 'Creación' },
  actualizacion: { color: '#f59e0b', label: 'Actualización' },
  revision:     { color: '#22c55e', label: 'Revisión' },
}

const W = 640
const H = 200
const PAD = { top: 20, right: 24, bottom: 40, left: 72 }

function formatDate(iso: string) {
  return new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', year: '2-digit' }).format(new Date(iso))
}

function fmtMXN(v: number) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 0 }).format(v)
}

export default function PrecioLineChart({ data }: { data: DataPoint[] }) {
  const prices = data.map(d => d.precio_exworks_mxn).filter((v): v is number => v != null)
  if (prices.length === 0) return (
    <p className="text-xs text-center py-8" style={{ color: 'var(--c-text-3)' }}>Sin datos de precio</p>
  )

  const minP = Math.min(...prices)
  const maxP = Math.max(...prices)
  const rangeP = maxP - minP || 1

  const chartW = W - PAD.left - PAD.right
  const chartH = H - PAD.top - PAD.bottom

  const points = data
    .filter(d => d.precio_exworks_mxn != null)
    .map((d, i, arr) => ({
      ...d,
      x: PAD.left + (arr.length === 1 ? chartW / 2 : (i / (arr.length - 1)) * chartW),
      y: PAD.top + chartH - ((d.precio_exworks_mxn! - minP) / rangeP) * chartH,
    }))

  const polyline = points.map(p => `${p.x},${p.y}`).join(' ')

  // Y axis ticks
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(t => ({
    val: minP + t * rangeP,
    y: PAD.top + chartH - t * chartH,
  }))

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}>
      {/* Grid lines */}
      {yTicks.map((t, i) => (
        <g key={i}>
          <line x1={PAD.left} x2={W - PAD.right} y1={t.y} y2={t.y}
            stroke="var(--c-border)" strokeWidth={0.8} strokeDasharray="3,3" />
          <text x={PAD.left - 8} y={t.y + 4} textAnchor="end" fontSize={9} fill="var(--c-text-3)" fontFamily="monospace">
            {fmtMXN(t.val)}
          </text>
        </g>
      ))}

      {/* Line */}
      {points.length > 1 && (
        <polyline points={polyline} fill="none" stroke="rgba(0,174,142,0.5)" strokeWidth={1.5} strokeLinejoin="round" />
      )}

      {/* Area fill */}
      {points.length > 1 && (
        <polygon
          points={`${points[0].x},${PAD.top + chartH} ${polyline} ${points[points.length - 1].x},${PAD.top + chartH}`}
          fill="rgba(0,174,142,0.06)"
        />
      )}

      {/* Points */}
      {points.map((p, i) => {
        const cfg = TIPO_CONFIG[p.tipo] || TIPO_CONFIG.creacion
        return (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={5} fill={cfg.color} stroke="var(--c-surface)" strokeWidth={2} />
            {/* Date label */}
            <text x={p.x} y={PAD.top + chartH + 14} textAnchor="middle" fontSize={8.5}
              fill="var(--c-text-3)" fontFamily="sans-serif">
              {formatDate(p.date)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
