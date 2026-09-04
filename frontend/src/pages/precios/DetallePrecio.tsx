import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft, Save, Eye, Clock, TrendingUp, TrendingDown, Minus,
  Package, Building2, User, MapPin, ExternalLink, Check, X,
} from 'lucide-react'
import Layout from '../../components/Layout'
import ThemeToggle from '../../components/ThemeToggle'
import PrecioLineChart from '../../components/PrecioLineChart'
import api from '../../services/api'
import { useAuthStore } from '../../stores/authStore'

interface Registro {
  id: number
  fk_vendedor: number
  fk_cliente: number
  fk_punto_entrega: number
  fk_material: number
  cliente: string
  punto_entrega: string
  material: string
  material_codigo: string | null
  vendedor: string
  moneda_base: string
  precio_base: string | null
  precio_exworks_mxn: string | null
  precio_exworks_usd: string | null
  precio_exworks_eur: string | null
  precio_exworks_yen: string | null
  costo_variable: string | null
  costo_flete: string | null
  utilidad_actual: string | null
  porcentaje_ganancia: string | null
  ganancia_minima_pct: string | null
  status: string
  periodo_inicio: string | null
  periodo_fin: string | null
  dist_ch: string | null
  precio_actual_ysd: string | null
  moneda_actual_ysd: string | null
  puede_editar?: boolean
}

interface HistorialEntry {
  id: number
  fk_tabla_general: number
  tipo: string
  precio_base: string | null
  moneda_base: string | null
  precio_exworks_mxn: string | null
  notas: string | null
  fk_usuario: number
  usuario?: string | null
  created_at: string | null
}

interface MovimientoEntry {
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

const statusConfig: Record<string, { label: string; bg: string; color: string }> = {
  borrador:  { label: 'Borrador',  bg: 'var(--chip-borrador-bg)',  color: 'var(--chip-borrador-fg)'  },
  pendiente: { label: 'Pendiente', bg: 'var(--chip-pendiente-bg)', color: 'var(--chip-pendiente-fg)' },
  aprobado:  { label: 'Aprobado',  bg: 'var(--chip-aprobado-bg)',  color: 'var(--chip-aprobado-fg)'  },
  publicado: { label: 'Publicado', bg: 'var(--chip-publicado-bg)', color: 'var(--chip-publicado-fg)' },
}
const siguienteStatus: Record<string, string> = { borrador: 'pendiente', pendiente: 'aprobado', aprobado: 'publicado' }
const labelSiguiente: Record<string, string> = { borrador: 'Enviar a revisión', pendiente: 'Aprobar', aprobado: 'Publicar' }

const TIPO_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  creacion:      { label: 'Creación',      color: '#00ae8e', bg: 'rgba(0,174,142,0.1)'  },
  actualizacion: { label: 'Actualización', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)'  },
  revision:      { label: 'Revisión',      color: '#22c55e', bg: 'rgba(34,197,94,0.1)'   },
}

const FLAG: Record<string, string> = { MXN: 'mx', USD: 'us', EUR: 'eu', YEN: 'jp' }

function parseDateSafe(value: string | null): Date | null {
  if (!value) return null
  const raw = value.trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    const d = new Date(raw.includes('T') ? raw : `${raw.slice(0, 10)}T12:00:00`)
    return Number.isNaN(d.getTime()) ? null : d
  }
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? null : d
}

function getExpiryInfo(periodoFin: string | null) {
  const fin = parseDateSafe(periodoFin)
  if (!fin) return null
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  const diffDays = Math.ceil((fin.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24))
  if (Number.isNaN(diffDays)) return null
  if (diffDays < 0)   return { color: '#ef4444', bg: 'rgba(239,68,68,0.1)',  border: 'rgba(239,68,68,0.3)',  label: `Vencido hace ${Math.abs(diffDays)} días` }
  if (diffDays <= 30) return { color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', border: 'rgba(245,158,11,0.3)', label: `Vence en ${diffDays} días` }
  return               { color: '#22c55e', bg: 'rgba(34,197,94,0.1)',  border: 'rgba(34,197,94,0.3)',  label: `Vigente · ${diffDays} días` }
}

function fmtNum(val: string | null) {
  if (!val) return '—'
  return new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(parseFloat(val))
}

function fmtMoney(val: string | null, moneda = 'MXN') {
  if (!val) return '—'
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: moneda === 'YEN' ? 'JPY' : moneda, minimumFractionDigits: 2 }).format(parseFloat(val))
}

function fmtPct(val: string | null) {
  return val ? `${parseFloat(val).toFixed(2)}%` : '—'
}

function fmtDate(value: string | null) {
  if (!value) return '—'
  const raw = value.trim()
  if (/^[A-Za-záéíóúÁÉÍÓÚ]{3}\s+\d{4}$/.test(raw)) return raw
  const d = parseDateSafe(raw)
  if (!d) return raw
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit', month: 'short', year: 'numeric',
  }).format(d)
}

function fmtDateTime(iso: string | null) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(d)
}

export default function DetallePrecio() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { usuario } = useAuthStore()
  const fromRevisiones =
    (location.state as { from?: string } | null)?.from === 'revisiones'
    || new URLSearchParams(location.search).get('from') === 'revisiones'
  const [registro, setRegistro] = useState<Registro | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [precioBase, setPrecioBase] = useState('')
  const [monedaBase, setMonedaBase] = useState('')
  const [historial, setHistorial] = useState<HistorialEntry[]>([])
  const [movimientos, setMovimientos] = useState<MovimientoEntry[]>([])
  const [notasRevision, setNotasRevision] = useState('')
  const [revisando, setRevisando] = useState(false)
  const [showRevisarForm, setShowRevisarForm] = useState(false)
  const [showRechazarForm, setShowRechazarForm] = useState(false)
  const [notasRechazo, setNotasRechazo] = useState('')
  const [activeTab, setActiveTab] = useState<'historial' | 'movimientos'>('historial')

  const cargar = useCallback(async () => {
    const res = await api.get(`/tabla-general/${id}`)
    const data = res.data as Registro
    setRegistro(data)
    setPrecioBase(data.precio_base || '')
    setMonedaBase(data.moneda_base || 'USD')

    const [hRes, mRes] = await Promise.all([
      api.get(`/tabla-general/${id}/historial`),
      api.get('/tabla-general/movimientos/por-cliente-material', {
        params: { fk_cliente: data.fk_cliente, fk_material: data.fk_material },
      }),
    ])
    setHistorial(hRes.data)
    setMovimientos(mRes.data)
  }, [id])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        await cargar()
      } catch {
        if (!cancelled) navigate(fromRevisiones ? '/precios/revisiones' : '/precios')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [cargar, navigate, fromRevisiones])

  const handleGuardar = async () => {
    setSaving(true); setError('')
    try {
      await api.put(`/tabla-general/${id}`, {
        precio_base: parseFloat(precioBase),
        moneda_base: monedaBase,
      })
      await cargar()
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } } }
      setError(e.response?.data?.detail || 'Error al guardar')
    } finally { setSaving(false) }
  }

  const handleCambioStatus = async (nextStatus?: string) => {
    if (!registro) return
    const next = nextStatus || siguienteStatus[registro.status]
    if (!next) return
    setSaving(true); setError('')
    try {
      const res = await api.put(`/tabla-general/${id}`, { status: next })
      setRegistro(res.data)
      if (next === 'aprobado' || next === 'pendiente') {
        window.dispatchEvent(new Event('pendientes-invalidate'))
      }
      if (fromRevisiones && (next === 'aprobado' || next === 'borrador')) {
        navigate('/precios/revisiones')
      }
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } } }
      setError(e.response?.data?.detail || 'Error al cambiar status')
    } finally { setSaving(false) }
  }

  const handleRechazar = async () => {
    if (!registro) return
    setSaving(true); setError('')
    try {
      await api.post(`/tabla-general/${id}/rechazar`, {
        notas: notasRechazo.trim() || null,
      })
      setShowRechazarForm(false)
      setNotasRechazo('')
      window.dispatchEvent(new Event('pendientes-invalidate'))
      if (fromRevisiones) {
        navigate('/precios/revisiones')
        return
      }
      await cargar()
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } } }
      setError(e.response?.data?.detail || 'Error al rechazar')
    } finally { setSaving(false) }
  }

  const handleMarcarRevisado = async () => {
    setRevisando(true); setError('')
    try {
      await api.post(`/tabla-general/${id}/revisar`, { notas: notasRevision || null })
      setNotasRevision('')
      setShowRevisarForm(false)
      const hRes = await api.get(`/tabla-general/${id}/historial`)
      setHistorial(hRes.data)
      const mRes = await api.get('/tabla-general/movimientos/por-cliente-material', {
        params: { fk_cliente: registro!.fk_cliente, fk_material: registro!.fk_material },
      })
      setMovimientos(mRes.data)
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } } }
      setError(e.response?.data?.detail || 'Error al registrar revisión')
    } finally { setRevisando(false) }
  }

  const s = registro ? (statusConfig[registro.status] || statusConfig.borrador) : null
  const pct = parseFloat(registro?.porcentaje_ganancia || '0')
  const min = parseFloat(registro?.ganancia_minima_pct || '0')
  const hasMin = !!registro?.ganancia_minima_pct
  const marginOk = !hasMin || pct >= min
  const puedeEditar = !!registro && (
    registro.puede_editar === true ||
    (registro.puede_editar === undefined && (
      usuario?.rol === 'administrador' ||
      (usuario?.rol === 'vendedor' && registro.status === 'borrador')
    ))
  )
  const esAdmin = usuario?.rol === 'administrador'
  const puedeEnviarRevision = registro && registro.status === 'borrador' && (
    esAdmin || (usuario?.rol === 'vendedor' && puedeEditar)
  )
  const puedeAprobar = registro && registro.status === 'pendiente' && esAdmin
  const puedePublicar = registro && registro.status === 'aprobado' && esAdmin
  const dirty = !!registro && (
    precioBase !== (registro.precio_base || '') ||
    monedaBase !== (registro.moneda_base || '')
  )
  const hasSap = !!(registro?.precio_actual_ysd || registro?.moneda_actual_ysd || registro?.dist_ch)
  const expiry = registro ? getExpiryInfo(registro.periodo_fin) : null

  const sapDelta = (() => {
    if (!registro?.precio_actual_ysd || !registro.precio_exworks_mxn) return null
    const sap = parseFloat(registro.precio_actual_ysd)
    const prop = parseFloat(registro.precio_exworks_mxn)
    if (!sap || Number.isNaN(sap) || Number.isNaN(prop)) return null
    return ((prop - sap) / sap) * 100
  })()

  const pageToolbar = (
    <div className="flex flex-wrap items-center gap-3 px-5 py-2.5">
      <div className="flex items-center gap-2.5 flex-shrink-0 min-w-0">
        <button
          type="button"
          onClick={() => navigate(fromRevisiones || (esAdmin && registro?.status === 'pendiente')
            ? '/precios/revisiones'
            : '/precios')}
          className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ color: 'var(--c-text-2)', border: '1px solid var(--c-border)', background: 'transparent', cursor: 'pointer' }}
          title={fromRevisiones || (esAdmin && registro?.status === 'pendiente')
            ? 'Volver a revisiones'
            : 'Volver a precios'}
        >
          <ArrowLeft size={15} />
        </button>
        <div className="min-w-0">
          <p
            className="text-[15px] font-bold leading-tight truncate"
            style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}
          >
            {loading ? 'Detalle de precio' : (registro?.material || 'Detalle')}
          </p>
          <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--c-text-3)' }}>
            {loading
              ? 'Cargando…'
              : `#${id}${registro?.material_codigo ? ` · ${registro.material_codigo}` : ''}${registro?.cliente ? ` · ${registro.cliente}` : ''}`}
          </p>
        </div>
      </div>
      <div className="flex-1 min-w-[40px]" />
      <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
        {!loading && registro && s && (
          <>
            <span
              className="inline-flex items-center text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider"
              style={{ background: s.bg, color: s.color }}
            >
              {s.label}
            </span>
            {puedeEnviarRevision && (
              <button
                type="button"
                onClick={() => handleCambioStatus('pendiente')}
                disabled={saving}
                className="px-3.5 py-1.5 text-[12px] font-semibold rounded-lg text-white transition-all disabled:opacity-50"
                style={{ background: '#00ae8e', border: 'none', cursor: 'pointer' }}
              >
                {saving ? '…' : labelSiguiente.borrador}
              </button>
            )}
            {puedeAprobar && (
              <>
                <button
                  type="button"
                  onClick={() => handleCambioStatus('aprobado')}
                  disabled={saving}
                  className="flex items-center gap-1 px-3 py-1.5 text-[12px] font-semibold rounded-lg text-white disabled:opacity-50"
                  style={{ background: 'var(--c-accent)', border: 'none', cursor: 'pointer' }}
                >
                  <Check size={13} /> Aprobar
                </button>
                <button
                  type="button"
                  onClick={() => setShowRechazarForm(v => !v)}
                  disabled={saving}
                  className="flex items-center gap-1 px-3 py-1.5 text-[12px] font-semibold rounded-lg disabled:opacity-50"
                  style={{
                    background: showRechazarForm ? 'rgba(239,68,68,0.15)' : 'var(--c-surface-2)',
                    color: '#ef4444',
                    border: '1px solid rgba(239,68,68,0.3)',
                    cursor: 'pointer',
                  }}
                >
                  <X size={13} /> Rechazar
                </button>
              </>
            )}
            {puedePublicar && (
              <button
                type="button"
                onClick={() => handleCambioStatus('publicado')}
                disabled={saving}
                className="px-3.5 py-1.5 text-[12px] font-semibold rounded-lg text-white transition-all disabled:opacity-50"
                style={{ background: '#00ae8e', border: 'none', cursor: 'pointer' }}
              >
                {saving ? '…' : labelSiguiente.aprobado}
              </button>
            )}
          </>
        )}
        <div className="w-px h-5 mx-0.5" style={{ background: 'var(--c-border)' }} />
        <ThemeToggle />
      </div>
    </div>
  )

  if (loading) {
    return (
      <Layout hideNavbar toolbar={pageToolbar}>
        <p className="text-sm" style={{ color: 'var(--c-text-3)' }}>Cargando…</p>
      </Layout>
    )
  }
  if (!registro || !s) return null

  const chartData = movimientos
    .filter(m => m.precio_exworks_mxn && m.created_at)
    .map(m => ({
      date: m.created_at!,
      precio_exworks_mxn: m.precio_exworks_mxn ? parseFloat(m.precio_exworks_mxn) : null,
      tipo: m.tipo,
      notas: m.notas,
      usuario: m.usuario,
      fk_tabla_general: m.fk_tabla_general,
    }))

  const cardStyle = { background: 'var(--c-surface)', border: '1px solid var(--c-border)' }
  const inputStyle: React.CSSProperties = {
    background: 'var(--c-surface-2)', border: '1px solid var(--c-border)', color: 'var(--c-text-1)',
    borderRadius: 8, fontSize: 13, outline: 'none', width: '100%', padding: '8px 12px',
  }

  const exworks = [
    { key: 'MXN', val: registro.precio_exworks_mxn },
    { key: 'USD', val: registro.precio_exworks_usd },
    { key: 'EUR', val: registro.precio_exworks_eur },
    { key: 'YEN', val: registro.precio_exworks_yen },
  ] as const

  const metaItems = [
    { icon: Building2, label: 'Cliente', value: registro.cliente },
    { icon: MapPin, label: 'Punto de entrega', value: registro.punto_entrega },
    { icon: User, label: 'Vendedor', value: registro.vendedor },
    { icon: Package, label: 'Material', value: registro.material_codigo || '—' },
  ]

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

      {showRechazarForm && puedeAprobar && (
        <div
          className="rounded-xl px-4 py-3 mb-4 flex flex-col sm:flex-row gap-2"
          style={{ background: 'rgba(239,68,68,0.04)', border: '1px solid rgba(239,68,68,0.25)' }}
        >
          <input
            value={notasRechazo}
            onChange={e => setNotasRechazo(e.target.value)}
            placeholder="Motivo del rechazo (opcional)…"
            className="flex-1 text-[12px] px-3 py-2 rounded-lg"
            style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', color: 'var(--c-text-1)', outline: 'none' }}
            autoFocus
          />
          <button
            type="button"
            onClick={handleRechazar}
            disabled={saving}
            className="text-[12px] font-semibold px-4 py-2 rounded-lg text-white disabled:opacity-50 flex-shrink-0"
            style={{ background: '#ef4444', border: 'none', cursor: 'pointer' }}
          >
            {saving ? '…' : 'Confirmar rechazo'}
          </button>
        </div>
      )}

      {/* Identidad + vigencia */}
      <div className="rounded-xl px-4 py-3.5 mb-4" style={cardStyle}>
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1 min-w-0">
            {metaItems.map(item => (
              <div key={item.label} className="min-w-0">
                <div className="flex items-center gap-1 mb-0.5">
                  <item.icon size={11} style={{ color: 'var(--c-text-3)' }} />
                  <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--c-text-3)' }}>
                    {item.label}
                  </span>
                </div>
                <p className="text-[12px] font-semibold truncate" style={{ color: 'var(--c-text-1)' }} title={item.value}>
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          {(expiry || registro.periodo_inicio || registro.periodo_fin) && (
            <div
              className="flex-shrink-0 rounded-lg px-3 py-2 lg:text-right"
              style={expiry ? { background: expiry.bg, border: `1px solid ${expiry.border}` } : { background: 'var(--c-surface-2)', border: '1px solid var(--c-border)' }}
            >
              {expiry && (
                <p className="text-[12px] font-bold" style={{ color: expiry.color }}>{expiry.label}</p>
              )}
              <p className="text-[11px] mt-0.5 tabular-nums" style={{ color: expiry?.color ?? 'var(--c-text-3)', opacity: 0.85 }}>
                {fmtDate(registro.periodo_inicio)} → {fmtDate(registro.periodo_fin)}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 mb-4">
        {/* Precio */}
        <div className="lg:col-span-3 rounded-xl p-5" style={cardStyle}>
          <div className="flex items-baseline justify-between gap-3 mb-4" style={{ borderBottom: '1px solid var(--c-border)', paddingBottom: 12 }}>
            <p className="text-[11px] font-semibold uppercase tracking-widest" style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-3)' }}>
              Precio
            </p>
            <div className="flex items-center gap-2">
              {FLAG[registro.moneda_base] && (
                <span className={`fi fi-${FLAG[registro.moneda_base]}`} style={{ fontSize: 13, borderRadius: 2 }} />
              )}
              <span
                className="text-[22px] font-bold tabular-nums leading-none"
                style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.02em' }}
              >
                {fmtNum(registro.precio_base)}
              </span>
              <span className="text-[12px] font-semibold" style={{ color: 'var(--c-text-3)' }}>
                {registro.moneda_base}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-1">
            {exworks.map(item => (
              <div
                key={item.key}
                className="rounded-lg px-2.5 py-2.5"
                style={{ background: 'var(--c-surface-2)', border: '1px solid var(--c-border)' }}
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <span className={`fi fi-${FLAG[item.key]}`} style={{ fontSize: 11, borderRadius: 2 }} />
                  <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--c-text-3)' }}>
                    {item.key}
                  </span>
                </div>
                <p
                  className="text-[14px] font-bold tabular-nums"
                  style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)' }}
                >
                  {fmtNum(item.val)}
                </p>
              </div>
            ))}
          </div>
          <p className="text-[10px] mt-2" style={{ color: 'var(--c-text-3)' }}>
            Exworks convertidos con el tipo de cambio del periodo
          </p>

          {puedeEditar && registro.status === 'borrador' && (
            <div className="mt-4 pt-4" style={{ borderTop: '1px solid var(--c-border)' }}>
              <p className="text-[11px] font-semibold uppercase tracking-widest mb-3" style={{ color: 'var(--c-text-3)' }}>
                Editar precio base
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--c-text-3)' }}>
                    Moneda
                  </label>
                  <select value={monedaBase} onChange={e => setMonedaBase(e.target.value)} style={inputStyle}>
                    <option value="USD">USD</option>
                    <option value="MXN">MXN</option>
                    <option value="EUR">EUR</option>
                    <option value="YEN">YEN</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--c-text-3)' }}>
                    Precio base
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={precioBase}
                    onChange={e => setPrecioBase(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={handleGuardar}
                disabled={saving || !dirty}
                className="flex items-center gap-2 px-3.5 py-2 text-[12px] font-semibold rounded-lg text-white disabled:opacity-50"
                style={{
                  background: dirty ? 'var(--c-accent)' : 'var(--c-surface-2)',
                  color: dirty ? '#fff' : 'var(--c-text-3)',
                  border: `1px solid ${dirty ? 'var(--c-accent)' : 'var(--c-border)'}`,
                  cursor: saving || !dirty ? 'default' : 'pointer',
                }}
              >
                <Save size={13} /> {saving ? 'Guardando…' : 'Guardar cambios'}
              </button>
            </div>
          )}
        </div>

        {/* Rentabilidad */}
        <div className="lg:col-span-2 rounded-xl p-5 flex flex-col" style={cardStyle}>
          <p
            className="text-[11px] font-semibold uppercase tracking-widest mb-4"
            style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-3)', borderBottom: '1px solid var(--c-border)', paddingBottom: 12 }}
          >
            Rentabilidad
          </p>

          <div className="mb-4">
            <p className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--c-text-3)' }}>
              % Ganancia
            </p>
            <p
              className="text-[32px] font-bold tabular-nums leading-none"
              style={{
                fontFamily: 'Red Hat Display, sans-serif',
                color: marginOk ? 'var(--c-green)' : 'var(--c-red)',
                letterSpacing: '-0.03em',
              }}
            >
              {fmtPct(registro.porcentaje_ganancia)}
            </p>
            {hasMin && (
              <div className="mt-3">
                <div className="flex justify-between text-[10px] mb-1">
                  <span style={{ color: 'var(--c-text-3)' }}>Mín. {fmtPct(registro.ganancia_minima_pct)}</span>
                  <span style={{ color: marginOk ? 'var(--c-green)' : 'var(--c-red)' }}>
                    {marginOk ? 'Cumple' : 'Bajo mínimo'}
                  </span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--c-surface-2)' }}>
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, Math.max(4, (pct / Math.max(min * 1.5, pct, 1)) * 100))}%`,
                      background: marginOk ? 'var(--c-green)' : 'var(--c-red)',
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="mt-auto space-y-0">
            {[
              { label: 'Costo variable', value: fmtMoney(registro.costo_variable) },
              { label: 'Utilidad', value: fmtMoney(registro.utilidad_actual) },
              ...(registro.costo_flete ? [{ label: 'Flete', value: fmtMoney(registro.costo_flete) }] : []),
            ].map(row => (
              <div
                key={row.label}
                className="flex justify-between items-center py-2"
                style={{ borderTop: '1px solid var(--c-row-border)' }}
              >
                <span className="text-[12px]" style={{ color: 'var(--c-text-2)' }}>{row.label}</span>
                <span className="text-[12px] font-semibold tabular-nums" style={{ color: 'var(--c-text-1)' }}>{row.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* SAP solo si hay datos */}
      {hasSap && (
        <div className="rounded-xl p-4 mb-4" style={cardStyle}>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider mb-0.5" style={{ color: 'var(--c-text-3)' }}>
                Precio actual SAP (YSD549)
              </p>
              <div className="flex items-baseline gap-2">
                <span
                  className="text-[18px] font-bold tabular-nums"
                  style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)' }}
                >
                  {registro.precio_actual_ysd
                    ? fmtMoney(registro.precio_actual_ysd, registro.moneda_actual_ysd || 'MXN')
                    : '—'}
                </span>
                {registro.dist_ch && (
                  <span className="text-[11px]" style={{ color: 'var(--c-text-3)' }}>
                    Canal {registro.dist_ch}
                  </span>
                )}
              </div>
            </div>

            {sapDelta != null && (
              <div
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg"
                style={{
                  background: sapDelta > 0.05 ? 'rgba(34,197,94,0.1)' : sapDelta < -0.05 ? 'rgba(239,68,68,0.1)' : 'var(--c-surface-2)',
                  border: '1px solid var(--c-border)',
                }}
              >
                {sapDelta > 0.05 ? <TrendingUp size={13} style={{ color: 'var(--c-green)' }} />
                  : sapDelta < -0.05 ? <TrendingDown size={13} style={{ color: 'var(--c-red)' }} />
                    : <Minus size={13} style={{ color: 'var(--c-text-3)' }} />}
                <span
                  className="text-[12px] font-semibold tabular-nums"
                  style={{
                    color: sapDelta > 0.05 ? 'var(--c-green)' : sapDelta < -0.05 ? 'var(--c-red)' : 'var(--c-text-2)',
                  }}
                >
                  {sapDelta > 0 ? '+' : ''}{sapDelta.toFixed(1)}% vs propuesto MXN
                </span>
              </div>
            )}

            <p className="text-[11px] sm:ml-auto" style={{ color: 'var(--c-text-3)' }}>
              Propuesto: {fmtMoney(registro.precio_exworks_mxn)}
            </p>
          </div>
        </div>
      )}

      {/* Historial / Movimientos */}
      <div className="rounded-xl overflow-hidden" style={cardStyle}>
        <div className="flex flex-wrap items-center" style={{ borderBottom: '1px solid var(--c-border)' }}>
          {([
            { key: 'historial', label: 'Historial', icon: <Clock size={13} /> },
            { key: 'movimientos', label: 'Tendencia', icon: <TrendingUp size={13} /> },
          ] as const).map(tab => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className="flex items-center gap-2 px-4 py-3 text-[12px] font-semibold transition-colors"
              style={{
                background: activeTab === tab.key ? 'var(--c-surface-2)' : 'transparent',
                color: activeTab === tab.key ? 'var(--c-accent)' : 'var(--c-text-3)',
                borderBottom: activeTab === tab.key ? '2px solid var(--c-accent)' : '2px solid transparent',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              {tab.icon}{tab.label}
            </button>
          ))}

          <div className="ml-auto flex items-center gap-2 px-3 py-2">
            <button
              type="button"
              onClick={() => navigate(
                `/precios/movimientos?clienteId=${registro.fk_cliente}&materialId=${registro.fk_material}`
                + `&clienteNombre=${encodeURIComponent(registro.cliente)}`
                + `&materialNombre=${encodeURIComponent(registro.material)}`,
              )}
              className="flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg"
              style={{
                background: 'transparent',
                color: 'var(--c-text-3)',
                border: '1px solid var(--c-border)',
                cursor: 'pointer',
              }}
              title="Ver movimientos del cliente + material"
            >
              <ExternalLink size={11} /> Ver todos
            </button>
            <button
              type="button"
              onClick={() => setShowRevisarForm(v => !v)}
              className="flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1.5 rounded-lg"
              style={{
                background: showRevisarForm ? 'rgba(34,197,94,0.15)' : 'rgba(34,197,94,0.08)',
                color: '#22c55e',
                border: '1px solid rgba(34,197,94,0.25)',
                cursor: 'pointer',
              }}
            >
              <Eye size={12} /> Revisado
            </button>
          </div>
        </div>

        {showRevisarForm && (
          <div className="px-4 py-3" style={{ borderBottom: '1px solid var(--c-border)', background: 'rgba(34,197,94,0.04)' }}>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={notasRevision}
                onChange={e => setNotasRevision(e.target.value)}
                placeholder="Notas de revisión (opcional)…"
                className="flex-1 text-[12px] px-3 py-2 rounded-lg"
                style={{ background: 'var(--c-surface-2)', border: '1px solid var(--c-border)', color: 'var(--c-text-1)', outline: 'none' }}
              />
              <button
                type="button"
                onClick={handleMarcarRevisado}
                disabled={revisando}
                className="text-[12px] font-semibold px-4 py-2 rounded-lg text-white disabled:opacity-50 flex-shrink-0"
                style={{ background: 'var(--c-accent)', border: 'none', cursor: 'pointer' }}
              >
                {revisando ? '…' : 'Confirmar'}
              </button>
            </div>
          </div>
        )}

        {activeTab === 'historial' && (
          <div>
            {historial.length === 0 ? (
              <p className="text-[12px] px-5 py-10 text-center" style={{ color: 'var(--c-text-3)' }}>
                Sin historial para este precio
              </p>
            ) : (
              <div>
                {[...historial].reverse().map(entry => {
                  const tc = TIPO_CONFIG[entry.tipo] || TIPO_CONFIG.revision
                  return (
                    <div
                      key={entry.id}
                      className="px-4 py-3 flex items-start gap-3"
                      style={{ borderBottom: '1px solid var(--c-row-border)' }}
                    >
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full mt-0.5 shrink-0"
                        style={{ background: tc.bg, color: tc.color }}
                      >
                        {tc.label}
                      </span>
                      <div className="flex-1 min-w-0">
                        {entry.precio_exworks_mxn && (
                          <span className="text-[13px] font-semibold tabular-nums" style={{ color: 'var(--c-text-1)' }}>
                            {fmtMoney(entry.precio_exworks_mxn)}
                          </span>
                        )}
                        {entry.usuario && (
                          <span className="text-[11px] ml-2" style={{ color: 'var(--c-text-3)' }}>
                            {entry.usuario}
                          </span>
                        )}
                        {entry.notas && (
                          <p className="text-[12px] mt-0.5" style={{ color: 'var(--c-text-2)' }}>{entry.notas}</p>
                        )}
                      </div>
                      <span className="text-[11px] shrink-0" style={{ color: 'var(--c-text-3)' }}>
                        {fmtDateTime(entry.created_at)}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'movimientos' && (
          <div className="p-4">
            <div className="flex flex-wrap items-center gap-3 mb-3">
              {Object.entries(TIPO_CONFIG).map(([key, cfg]) => (
                <div key={key} className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full" style={{ background: cfg.color }} />
                  <span className="text-[11px]" style={{ color: 'var(--c-text-3)' }}>{cfg.label}</span>
                </div>
              ))}
              <span className="ml-auto text-[11px]" style={{ color: 'var(--c-text-3)' }}>
                {movimientos.length} evento{movimientos.length !== 1 ? 's' : ''} · mismo cliente + material
              </span>
            </div>

            <PrecioLineChart data={chartData} />

            {movimientos.length > 0 && (
              <div className="mt-3 max-h-44 overflow-y-auto" style={{ borderTop: '1px solid var(--c-border)', paddingTop: 10 }}>
                {[...movimientos].reverse().map(m => {
                  const tc = TIPO_CONFIG[m.tipo] || TIPO_CONFIG.revision
                  return (
                    <div key={m.id} className="flex items-center gap-2.5 text-[11px] py-1.5">
                      <span
                        className="font-bold shrink-0 px-1.5 py-0.5 rounded text-[10px]"
                        style={{ background: tc.bg, color: tc.color }}
                      >
                        {tc.label}
                      </span>
                      <span className="font-semibold tabular-nums" style={{ color: 'var(--c-text-1)' }}>
                        {fmtMoney(m.precio_exworks_mxn)}
                      </span>
                      <span style={{ color: 'var(--c-text-3)' }}>{m.usuario}</span>
                      {m.notas && <span className="truncate" style={{ color: 'var(--c-text-2)' }}>· {m.notas}</span>}
                      <span className="ml-auto shrink-0" style={{ color: 'var(--c-text-3)' }}>
                        {fmtDate(m.created_at)}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  )
}
