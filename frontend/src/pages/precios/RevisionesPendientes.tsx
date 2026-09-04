import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ClipboardCheck, Check, X, RefreshCw, ArrowLeft, Package, Building2, User,
} from 'lucide-react'
import Layout from '../../components/Layout'
import ThemeToggle from '../../components/ThemeToggle'
import api from '../../services/api'

interface Pendiente {
  id: number
  fk_cliente: number
  fk_material: number
  cliente: string
  punto_entrega: string
  material: string
  material_codigo: string | null
  vendedor: string
  moneda_base: string
  precio_base: string | null
  precio_exworks_mxn: string | null
  porcentaje_ganancia: string | null
  ganancia_minima_pct: string | null
  periodo_inicio: string | null
  periodo_fin: string | null
}

const FLAG: Record<string, string> = { MXN: 'mx', USD: 'us', EUR: 'eu', YEN: 'jp' }

function fmtNum(val: string | null) {
  if (!val) return '—'
  return new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(parseFloat(val))
}

function fmtMoney(val: string | null) {
  if (!val) return '—'
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 }).format(parseFloat(val))
}

function fmtPct(val: string | null) {
  return val ? `${parseFloat(val).toFixed(2)}%` : '—'
}

function fmtDate(value: string | null) {
  if (!value) return '—'
  const raw = value.trim()
  if (/^[A-Za-záéíóúÁÉÍÓÚ]{3}\s+\d{4}$/.test(raw)) return raw
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    const d = new Date(raw.includes('T') ? raw : `${raw.slice(0, 10)}T12:00:00`)
    if (!Number.isNaN(d.getTime())) {
      return new Intl.DateTimeFormat('es-MX', {
        day: '2-digit', month: 'short', year: 'numeric',
      }).format(d)
    }
  }
  const d = new Date(raw)
  if (!Number.isNaN(d.getTime())) {
    return new Intl.DateTimeFormat('es-MX', {
      day: '2-digit', month: 'short', year: 'numeric',
    }).format(d)
  }
  return raw
}

export default function RevisionesPendientes() {
  const navigate = useNavigate()
  const [items, setItems] = useState<Pendiente[]>([])
  const [loading, setLoading] = useState(true)
  const [actingId, setActingId] = useState<number | null>(null)
  const [rejectId, setRejectId] = useState<number | null>(null)
  const [rejectNotas, setRejectNotas] = useState('')
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get('/tabla-general/pendientes')
      setItems(res.data)
      window.dispatchEvent(new Event('pendientes-invalidate'))
    } catch {
      setError('No se pudieron cargar las solicitudes')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  const aprobar = async (id: number) => {
    setActingId(id)
    setError('')
    try {
      await api.put(`/tabla-general/${id}`, { status: 'aprobado' })
      setItems(prev => prev.filter(p => p.id !== id))
      window.dispatchEvent(new Event('pendientes-invalidate'))
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } } }
      setError(e.response?.data?.detail || 'Error al aprobar')
    } finally {
      setActingId(null)
    }
  }

  const rechazar = async (id: number) => {
    setActingId(id)
    setError('')
    try {
      await api.post(`/tabla-general/${id}/rechazar`, {
        notas: rejectNotas.trim() || null,
      })
      setItems(prev => prev.filter(p => p.id !== id))
      setRejectId(null)
      setRejectNotas('')
      window.dispatchEvent(new Event('pendientes-invalidate'))
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } } }
      setError(e.response?.data?.detail || 'Error al rechazar')
    } finally {
      setActingId(null)
    }
  }

  const pageToolbar = (
    <div className="flex flex-wrap items-center gap-3 px-5 py-2.5">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => navigate('/precios')}
          className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ color: 'var(--c-text-2)', border: '1px solid var(--c-border)', background: 'transparent', cursor: 'pointer' }}
          title="Volver a precios"
        >
          <ArrowLeft size={15} />
        </button>
        <div className="min-w-0">
          <p
            className="text-[15px] font-bold leading-tight"
            style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}
          >
            Revisiones
          </p>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
            {loading ? 'Cargando…' : `${items.length} solicitud${items.length !== 1 ? 'es' : ''} pendiente${items.length !== 1 ? 's' : ''}`}
          </p>
        </div>
      </div>
      <div className="flex-1" />
      <button
        type="button"
        onClick={cargar}
        disabled={loading}
        className="w-8 h-8 rounded-lg flex items-center justify-center"
        style={{
          background: 'var(--c-surface-2)',
          border: '1px solid var(--c-border)',
          color: 'var(--c-text-3)',
          cursor: 'pointer',
        }}
        title="Actualizar"
      >
        <RefreshCw size={14} className={loading ? 'animate-spin' : undefined} />
      </button>
      <div className="w-px h-5" style={{ background: 'var(--c-border)' }} />
      <ThemeToggle />
    </div>
  )

  return (
    <Layout hideNavbar toolbar={pageToolbar}>
      {error && (
        <div
          className="rounded-xl px-4 py-2.5 text-[13px] mb-4"
          style={{ background: 'rgba(242,79,79,0.1)', border: '1px solid rgba(242,79,79,0.2)', color: 'var(--c-red)' }}
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 gap-2" style={{ color: 'var(--c-text-3)' }}>
          <RefreshCw size={16} className="animate-spin" />
          <span className="text-[13px]">Cargando solicitudes…</span>
        </div>
      ) : items.length === 0 ? (
        <div
          className="rounded-xl px-6 py-16 flex flex-col items-center text-center"
          style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}
        >
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center mb-3"
            style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.2)' }}
          >
            <ClipboardCheck size={22} style={{ color: '#16a34a' }} />
          </div>
          <p className="text-[15px] font-semibold" style={{ color: 'var(--c-text-1)' }}>
            No hay solicitudes pendientes
          </p>
          <p className="text-[13px] mt-1 max-w-sm" style={{ color: 'var(--c-text-3)' }}>
            Cuando un vendedor envíe una combinación a revisión, aparecerá aquí para que la apruebes o la devuelvas.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map(item => {
            const pct = parseFloat(item.porcentaje_ganancia || '0')
            const min = parseFloat(item.ganancia_minima_pct || '0')
            const hasMin = !!item.ganancia_minima_pct
            const marginOk = !hasMin || pct >= min
            const busy = actingId === item.id
            const rejecting = rejectId === item.id

            return (
              <div
                key={item.id}
                className="rounded-xl overflow-hidden"
                style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}
              >
                <div className="px-4 py-3.5 flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-5">
                  <button
                    type="button"
                    onClick={() => navigate(`/precios/${item.id}`, { state: { from: 'revisiones' } })}
                    className="flex-1 min-w-0 text-left"
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                        style={{ background: 'rgba(217,119,6,0.1)', border: '1px solid rgba(217,119,6,0.2)' }}
                      >
                        <Package size={15} style={{ color: '#d97706' }} />
                      </div>
                      <div className="min-w-0">
                        <p
                          className="text-[14px] font-bold truncate"
                          style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)' }}
                        >
                          {item.material}
                        </p>
                        <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--c-text-3)' }}>
                          #{item.id}
                          {item.material_codigo ? ` · ${item.material_codigo}` : ''}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
                          <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--c-text-2)' }}>
                            <Building2 size={11} /> {item.cliente}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--c-text-2)' }}>
                            <User size={11} /> {item.vendedor}
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-4 lg:gap-5 flex-shrink-0">
                    <div className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {FLAG[item.moneda_base] && (
                          <span className={`fi fi-${FLAG[item.moneda_base]}`} style={{ fontSize: 11, borderRadius: 2 }} />
                        )}
                        <span
                          className="text-[15px] font-bold tabular-nums"
                          style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)' }}
                        >
                          {fmtNum(item.precio_base)}
                        </span>
                        <span className="text-[10px] font-semibold" style={{ color: 'var(--c-text-3)' }}>
                          {item.moneda_base}
                        </span>
                      </div>
                      {item.moneda_base !== 'MXN' && item.precio_exworks_mxn && (
                        <p className="text-[11px] tabular-nums mt-0.5" style={{ color: 'var(--c-text-3)' }}>
                          {fmtMoney(item.precio_exworks_mxn)}
                        </p>
                      )}
                    </div>

                    <div className="text-right min-w-[64px]">
                      <p
                        className="text-[15px] font-bold tabular-nums"
                        style={{ color: marginOk ? 'var(--c-green)' : 'var(--c-red)' }}
                      >
                        {fmtPct(item.porcentaje_ganancia)}
                      </p>
                      <p className="text-[10px]" style={{ color: 'var(--c-text-3)' }}>
                        {hasMin ? `mín ${fmtPct(item.ganancia_minima_pct)}` : 'ganancia'}
                      </p>
                    </div>

                    <div className="text-right hidden sm:block min-w-[88px]">
                      <p className="text-[11px] font-medium" style={{ color: 'var(--c-text-2)' }}>
                        {fmtDate(item.periodo_inicio)}
                      </p>
                      <p className="text-[10px]" style={{ color: 'var(--c-text-3)' }}>
                        → {fmtDate(item.periodo_fin)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => aprobar(item.id)}
                        className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg text-white disabled:opacity-50"
                        style={{ background: 'var(--c-accent)', border: 'none', cursor: busy ? 'default' : 'pointer' }}
                        title="Aprobar"
                      >
                        <Check size={13} /> Aprobar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setRejectId(rejecting ? null : item.id)
                          setRejectNotas('')
                        }}
                        className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg disabled:opacity-50"
                        style={{
                          background: rejecting ? 'rgba(239,68,68,0.15)' : 'var(--c-surface-2)',
                          color: '#ef4444',
                          border: '1px solid rgba(239,68,68,0.3)',
                          cursor: busy ? 'default' : 'pointer',
                        }}
                        title="Rechazar"
                      >
                        <X size={13} /> Rechazar
                      </button>
                    </div>
                  </div>
                </div>

                {rejecting && (
                  <div
                    className="px-4 py-3 flex flex-col sm:flex-row gap-2"
                    style={{ borderTop: '1px solid var(--c-border)', background: 'rgba(239,68,68,0.04)' }}
                  >
                    <input
                      value={rejectNotas}
                      onChange={e => setRejectNotas(e.target.value)}
                      placeholder="Motivo del rechazo (opcional)…"
                      className="flex-1 text-[12px] px-3 py-2 rounded-lg"
                      style={{
                        background: 'var(--c-surface)',
                        border: '1px solid var(--c-border)',
                        color: 'var(--c-text-1)',
                        outline: 'none',
                      }}
                      autoFocus
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => rechazar(item.id)}
                      className="text-[12px] font-semibold px-4 py-2 rounded-lg text-white disabled:opacity-50 flex-shrink-0"
                      style={{ background: '#ef4444', border: 'none', cursor: 'pointer' }}
                    >
                      {busy ? '…' : 'Confirmar rechazo'}
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Layout>
  )
}
