import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Save } from 'lucide-react'
import Layout from '../../components/Layout'
import api from '../../services/api'
import { useAuthStore } from '../../stores/authStore'

interface Registro {
  id: number; fk_vendedor: number; fk_cliente: number; fk_punto_entrega: number
  fk_material: number; fk_planta: number; moneda_base: string; precio_base: string
  precio_exworks_mxn: string; precio_exworks_usd: string; precio_exworks_eur: string
  precio_exworks_yen: string; costo_variable: string | null; utilidad_actual: string | null
  porcentaje_ganancia: string | null; ganancia_minima_pct: string | null; status: string
  periodo_inicio: string | null; periodo_fin: string | null; dist_ch: string | null
  precio_actual_ysd: string | null; moneda_actual_ysd: string | null
}

const statusConfig: Record<string, { label: string; bg: string; color: string }> = {
  borrador:  { label: 'Borrador',  bg: 'var(--chip-borrador-bg)',  color: 'var(--chip-borrador-fg)'  },
  pendiente: { label: 'Pendiente', bg: 'var(--chip-pendiente-bg)', color: 'var(--chip-pendiente-fg)' },
  aprobado:  { label: 'Aprobado',  bg: 'var(--chip-aprobado-bg)',  color: 'var(--chip-aprobado-fg)'  },
  publicado: { label: 'Publicado', bg: 'var(--chip-publicado-bg)', color: 'var(--chip-publicado-fg)' },
}
const siguienteStatus: Record<string, string> = { borrador: 'pendiente', pendiente: 'aprobado', aprobado: 'publicado' }
const labelSiguiente: Record<string, string> = { borrador: 'Enviar a revisión', pendiente: 'Aprobar', aprobado: 'Publicar' }

export default function DetallePrecio() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { usuario } = useAuthStore()
  const [registro, setRegistro] = useState<Registro | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [precioBase, setPrecioBase] = useState('')
  const [monedaBase, setMonedaBase] = useState('')

  useEffect(() => {
    const fn = async () => {
      try {
        const res = await api.get(`/tabla-general/${id}`)
        setRegistro(res.data); setPrecioBase(res.data.precio_base || ''); setMonedaBase(res.data.moneda_base || 'USD')
      } catch { navigate('/precios') } finally { setLoading(false) }
    }
    fn()
  }, [id, navigate])

  const handleGuardar = async () => {
    setSaving(true); setError('')
    try {
      const res = await api.put(`/tabla-general/${id}`, { precio_base: parseFloat(precioBase), moneda_base: monedaBase })
      setRegistro(res.data)
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } } }
      setError(e.response?.data?.detail || 'Error al guardar')
    } finally { setSaving(false) }
  }

  const handleCambioStatus = async () => {
    if (!registro) return
    const next = siguienteStatus[registro.status]; if (!next) return
    setSaving(true)
    try {
      const res = await api.put(`/tabla-general/${id}`, { status: next }); setRegistro(res.data)
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } } }
      setError(e.response?.data?.detail || 'Error al cambiar status')
    } finally { setSaving(false) }
  }

  const fmt = (val: string | null, moneda = 'MXN') => {
    if (!val) return '—'
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: moneda, minimumFractionDigits: 2 }).format(parseFloat(val))
  }
  const fmtPct = (val: string | null) => val ? `${parseFloat(val).toFixed(2)}%` : '—'

  if (loading) return <Layout><p className="text-sm" style={{ color: 'var(--c-text-3)' }}>Cargando…</p></Layout>
  if (!registro) return null

  const s = statusConfig[registro.status] || statusConfig.borrador
  const pct = parseFloat(registro.porcentaje_ganancia || '0')
  const min = parseFloat(registro.ganancia_minima_pct || '0')
  const puedeEditar = usuario?.rol === 'administrador' || (usuario?.rol === 'vendedor' && registro.status === 'borrador')
  const puedeCambiarStatus = registro.status !== 'publicado' && (
    usuario?.rol === 'administrador' || (usuario?.rol === 'vendedor' && registro.status === 'borrador')
  )

  const cardStyle = { background: 'var(--c-surface)', border: '1px solid var(--c-border)' }
  const inputStyle: React.CSSProperties = { background: 'var(--c-surface-2)', border: '1px solid var(--c-border)', color: 'var(--c-text-1)', borderRadius: '8px', fontSize: '13px', outline: 'none', width: '100%', padding: '8px 12px' }
  const sectionHeadStyle = { fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-3)', borderBottom: '1px solid var(--c-border)', paddingBottom: '12px', marginBottom: '16px' }
  const labelStyle = { fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-3)' }

  const rowItem = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between items-center py-2.5" style={{ borderBottom: '1px solid var(--c-row-border)' }}>
      <span className="text-xs" style={{ color: 'var(--c-text-2)' }}>{label}</span>
      <span className="text-xs font-semibold" style={{ color: 'var(--c-text-1)' }}>{value}</span>
    </div>
  )

  const navbarActions = (
    <div className="flex items-center gap-3">
      <button onClick={() => navigate('/precios')} className="p-2 rounded-xl transition-colors"
        style={{ color: 'var(--c-text-2)', border: '1px solid var(--c-border)' }}>
        <ArrowLeft size={16} />
      </button>
      <span className="inline-flex items-center text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider"
        style={{ background: s.bg, color: s.color }}>{s.label}</span>
      {puedeCambiarStatus && (
        <button onClick={handleCambioStatus} disabled={saving}
          className="px-4 py-2 text-sm font-semibold rounded-xl text-white transition-all disabled:opacity-50"
          style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)' }}>
          {saving ? 'Procesando…' : labelSiguiente[registro.status]}
        </button>
      )}
    </div>
  )

  return (
    <Layout actions={navbarActions}>
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div className="rounded-xl p-5" style={cardStyle}>
          <p className="text-[11px] font-semibold uppercase tracking-widest" style={sectionHeadStyle}>Precios Exworks</p>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'MXN', val: fmt(registro.precio_exworks_mxn),           color: 'var(--c-green)' },
              { label: 'USD', val: fmt(registro.precio_exworks_usd, 'USD'),    color: 'var(--c-accent)' },
              { label: 'EUR', val: fmt(registro.precio_exworks_eur, 'EUR'),    color: 'var(--c-violet)' },
              { label: 'YEN', val: registro.precio_exworks_yen ? parseFloat(registro.precio_exworks_yen).toFixed(2) : '—', color: 'var(--c-amber)' },
            ].map(item => (
              <div key={item.label} className="rounded-xl p-3"
                style={{ background: 'var(--c-surface-2)', border: '1px solid var(--c-border)' }}>
                <div className="text-[10px] font-semibold uppercase tracking-widest mb-1.5"
                  style={{ fontFamily: 'Red Hat Display, sans-serif', color: item.color }}>{item.label}</div>
                <div className="text-base font-bold" style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)' }}>{item.val}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl p-5" style={cardStyle}>
          <p className="text-[11px] font-semibold uppercase tracking-widest" style={sectionHeadStyle}>Rentabilidad</p>
          {rowItem('Costo variable', fmt(registro.costo_variable))}
          {rowItem('Utilidad actual', fmt(registro.utilidad_actual))}
          <div className="flex justify-between items-center py-2.5" style={{ borderBottom: '1px solid var(--c-row-border)' }}>
            <span className="text-xs" style={{ color: 'var(--c-text-2)' }}>% Ganancia</span>
            <span className="text-sm font-bold" style={{ color: pct >= min ? 'var(--c-green)' : 'var(--c-red)' }}>
              {fmtPct(registro.porcentaje_ganancia)}
            </span>
          </div>
          {rowItem('% Mínimo requerido', fmtPct(registro.ganancia_minima_pct))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-4">
        <div className="rounded-xl p-5" style={cardStyle}>
          <p className="text-[11px] font-semibold uppercase tracking-widest" style={sectionHeadStyle}>Precio actual SAP (YSD549)</p>
          {rowItem('Precio ZC56', registro.precio_actual_ysd || '—')}
          {rowItem('Moneda', registro.moneda_actual_ysd || '—')}
          {rowItem('Canal distribución', registro.dist_ch || '—')}
        </div>
        <div className="rounded-xl p-5" style={cardStyle}>
          <p className="text-[11px] font-semibold uppercase tracking-widest" style={sectionHeadStyle}>Periodo</p>
          {rowItem('Inicio', registro.periodo_inicio || '—')}
          {rowItem('Fin', registro.periodo_fin || '—')}
        </div>
      </div>

      {puedeEditar && registro.status === 'borrador' && (
        <div className="rounded-xl p-5" style={cardStyle}>
          <p className="text-[11px] font-semibold uppercase tracking-widest" style={sectionHeadStyle}>Editar precio</p>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={labelStyle}>Moneda base</label>
              <select value={monedaBase} onChange={e => setMonedaBase(e.target.value)} style={inputStyle}>
                <option value="USD">USD</option><option value="MXN">MXN</option>
                <option value="EUR">EUR</option><option value="YEN">YEN</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={labelStyle}>Precio base</label>
              <input type="number" step="0.0001" value={precioBase}
                onChange={e => setPrecioBase(e.target.value)} style={inputStyle} />
            </div>
          </div>
          {error && (
            <div className="px-4 py-2.5 rounded-xl text-sm mb-4"
              style={{ background: 'rgba(242,79,79,0.1)', border: '1px solid rgba(242,79,79,0.2)', color: 'var(--c-red)' }}>
              {error}
            </div>
          )}
          <button onClick={handleGuardar} disabled={saving}
            className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl transition-all disabled:opacity-50"
            style={{ background: 'var(--c-surface-2)', border: '1px solid var(--c-border)', color: 'var(--c-text-1)' }}>
            <Save size={14} /> {saving ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      )}
    </Layout>
  )
}
