import { useEffect, useState } from 'react'
import { Save, Plus } from 'lucide-react'
import Layout from '../../components/Layout'
import ThemeToggle from '../../components/ThemeToggle'
import MonthPicker from '../../components/MonthPicker'
import { invalidateTiposCambioCache } from '../../components/TiposCambioNav'
import api from '../../services/api'

interface TipoCambio { id: number; periodo: string; moneda: string; tasa: string }

const monedas = ['USD', 'EUR', 'YEN', 'MXN']
const monedaAccent: Record<string, string> = { USD: 'var(--c-accent)', EUR: 'var(--c-violet)', YEN: 'var(--c-amber)', MXN: 'var(--c-green)' }
const monedaInputBorder: Record<string, string> = { USD: 'rgba(79,126,255,0.35)', EUR: 'rgba(168,122,254,0.35)', YEN: 'rgba(245,161,32,0.35)', MXN: 'rgba(18,217,142,0.35)' }
const monedaInputBg: Record<string, string> = { USD: 'rgba(79,126,255,0.06)', EUR: 'rgba(168,122,254,0.06)', YEN: 'rgba(245,161,32,0.06)', MXN: 'rgba(18,217,142,0.06)' }

export default function TiposCambio() {
  const [registros, setRegistros] = useState<TipoCambio[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')
  const [periodo, setPeriodo] = useState(() => {
    const now = new Date()
    const meses = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
    return `${meses[now.getMonth()]} ${now.getFullYear()}`
  })
  const [tasas, setTasas] = useState<Record<string, string>>({ USD: '17.7', EUR: '20.5', YEN: '0.12', MXN: '1.0' })

  const periodoActualLabel = () => {
    const now = new Date()
    const meses = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
    return `${meses[now.getMonth()]} ${now.getFullYear()}`
  }

  const cargar = async () => {
    try {
      const res = await api.get('/tipos-cambio/')
      setRegistros(res.data)
    } catch { /* silenciado */ } finally { setLoading(false) }
  }

  useEffect(() => { cargar() }, [])

  const handleGuardar = async () => {
    setSaving(true); setMensaje(''); setError('')
    try {
      await Promise.all(monedas.map(m => api.post('/tipos-cambio/', { periodo, moneda: m, tasa: parseFloat(tasas[m] || '0') })))
      const actual = periodoActualLabel()
      setPeriodo(actual)
      setMensaje(`Tipos de cambio para ${periodo} guardados`)
      invalidateTiposCambioCache()
      cargar()
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } } }
      setError(e.response?.data?.detail || 'Error al guardar')
    } finally { setSaving(false) }
  }

  const periodos = [...new Set(registros.map(r => r.periodo))].sort().reverse()
  const cardStyle = { background: 'var(--c-surface)', border: '1px solid var(--c-border)' }
  const inputStyle = { background: 'var(--c-surface-2)', border: '1px solid var(--c-border-2)', color: 'var(--c-text-1)', borderRadius: '8px', fontSize: '13px', outline: 'none', width: '100%', padding: '8px 12px' }
  const inputStyleFor = (m: string) => ({ ...inputStyle, background: monedaInputBg[m], border: `1px solid ${monedaInputBorder[m]}` })
  const labelStyle = { fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-3)' }
  const sectionTitle = { fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-3)', borderBottom: '1px solid var(--c-border)', paddingBottom: '12px', marginBottom: '16px' }

  const pageToolbar = (
    <div className="flex flex-wrap items-center gap-3 px-5 py-2.5">
      <div className="flex-shrink-0 min-w-[120px]">
        <p className="text-[15px] font-bold leading-tight"
          style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}>
          Tipos de cambio
        </p>
        <p className="text-[11px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
          {periodo}
        </p>
      </div>
      <div className="flex-1 min-w-[180px] flex justify-center" />
      <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
        <button onClick={handleGuardar} disabled={saving}
          className="flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl text-white transition-all disabled:opacity-50"
          style={{ background: '#00ae8e', border: 'none', cursor: 'pointer' }}>
          <Save size={14} />
          <span className="hidden sm:inline">{saving ? 'Guardando…' : 'Guardar tipos de cambio'}</span>
          <span className="sm:hidden">{saving ? '…' : 'Guardar'}</span>
        </button>
        <div className="w-px h-5 mx-0.5" style={{ background: 'var(--c-border)' }} />
        <ThemeToggle />
      </div>
    </div>
  )

  return (
    <Layout hideNavbar toolbar={pageToolbar}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Form */}
        <div className="rounded-xl p-5" style={cardStyle}>
          <p className="text-[11px] font-semibold uppercase tracking-widest" style={sectionTitle}>
            Agregar / Actualizar periodo
          </p>
          <div className="mb-4">
            <label className="block text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={labelStyle}>
              Periodo
            </label>
            <MonthPicker value={periodo} onChange={setPeriodo} />
          </div>
          <div className="grid grid-cols-2 gap-3 mb-4">
            {monedas.map(m => (
              <div key={m}>
                <label className="block text-[11px] font-semibold uppercase tracking-widest mb-1.5"
                  style={{ ...labelStyle, color: monedaAccent[m] }}>
                  {m} → MXN
                </label>
                <input type="number" step="0.0001" value={tasas[m]}
                  onChange={e => setTasas({ ...tasas, [m]: e.target.value })}
                  style={inputStyleFor(m)} placeholder="0.00" />
              </div>
            ))}
          </div>
          {mensaje && (
            <div className="px-4 py-2.5 rounded-xl text-sm mb-4"
              style={{ background: 'rgba(18,217,142,0.08)', border: '1px solid rgba(18,217,142,0.2)', color: 'var(--c-green)' }}>
              {mensaje}
            </div>
          )}
          {error && (
            <div className="px-4 py-2.5 rounded-xl text-sm mb-4"
              style={{ background: 'rgba(242,79,79,0.1)', border: '1px solid rgba(242,79,79,0.2)', color: 'var(--c-red)' }}>
              {error}
            </div>
          )}
        </div>

        {/* List */}
        <div className="rounded-xl p-5" style={cardStyle}>
          <p className="text-[11px] font-semibold uppercase tracking-widest" style={sectionTitle}>
            Periodos registrados
          </p>
          {loading ? (
            <p className="text-sm" style={{ color: 'var(--c-text-3)' }}>Cargando…</p>
          ) : periodos.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 gap-2">
              <Plus size={28} style={{ color: 'var(--c-border)' }} />
              <p className="text-sm" style={{ color: 'var(--c-text-3)' }}>No hay periodos registrados</p>
            </div>
          ) : (
            <div className="space-y-3">
              {periodos.map(p => {
                const tasasPeriodo = registros.filter(r => r.periodo === p)
                return (
                  <div key={p} className="rounded-xl p-3" style={{ background: 'var(--c-surface-2)', border: '1px solid var(--c-border-2)' }}>
                    <p className="text-xs font-bold mb-3"
                      style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-2)' }}>{p}</p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {tasasPeriodo.map(tc => (
                        <div key={tc.id} className="text-center">
                          <div className="text-[10px] font-semibold uppercase tracking-widest mb-1"
                            style={{ color: monedaAccent[tc.moneda] || 'var(--c-text-2)' }}>{tc.moneda}</div>
                          <div className="text-sm font-bold" style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)' }}>
                            {parseFloat(tc.tasa).toFixed(2)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </Layout>
  )
}
