import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Plus, Zap, AlertTriangle, CheckCircle } from 'lucide-react'
import Layout from '../../components/Layout'
import CatalogComboBox, { type Opcion } from '../../components/CatalogComboBox'
import api from '../../services/api'

interface SimInfo { costo_variable: number | null; fecha_carga: string | null; periodo: string | null }

const MARGEN_MIN = 25   // %
const MARGEN_MAX = 50   // gauge scale top

function defaultDates() {
  const hoy = new Date()
  const fin = new Date(hoy)
  fin.setMonth(fin.getMonth() + 3)
  const iso = (d: Date) => d.toISOString().split('T')[0]
  return { inicio: iso(hoy), fin: iso(fin) }
}

// ─── Margin gauge ───────────────────────────────────────────────────────────
function MarginGauge({ margen, min }: { margen: number | null; min: number }) {
  if (margen === null) return null

  const clampedPct = Math.min(Math.max(margen, 0), MARGEN_MAX)
  const fillWidth  = (clampedPct / MARGEN_MAX) * 100
  const threshPct  = (min / MARGEN_MAX) * 100
  const ok = margen >= min

  return (
    <div className="mt-2.5">
      {/* Track */}
      <div className="relative h-1.5 rounded-full overflow-visible"
        style={{ background: 'var(--c-border)' }}>
        {/* Fill */}
        <div className="absolute left-0 top-0 h-full rounded-full transition-all duration-200"
          style={{
            width: `${fillWidth}%`,
            background: ok ? '#22c55e' : '#ef4444',
          }} />
        {/* Threshold marker */}
        <div className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3 rounded-full"
          style={{
            left: `${threshPct}%`,
            background: 'var(--c-text-3)',
            opacity: 0.5,
          }} />
      </div>

      {/* Labels */}
      <div className="flex items-center justify-between mt-1.5">
        <span className="text-[10px]" style={{ color: 'var(--c-text-3)' }}>0%</span>
        <div className="flex items-center gap-1.5">
          {ok
            ? <CheckCircle size={11} color="#22c55e" />
            : <AlertTriangle size={11} color="#ef4444" />}
          <span className="text-[11px] font-semibold"
            style={{ color: ok ? '#22c55e' : '#ef4444' }}>
            Margen: {margen.toFixed(1)}%
          </span>
          {!ok && (
            <span className="text-[11px]" style={{ color: 'var(--c-text-3)' }}>
              — mínimo {min}%
            </span>
          )}
        </div>
        <span className="text-[10px]" style={{ color: 'var(--c-text-3)' }}>{MARGEN_MAX}%+</span>
      </div>
    </div>
  )
}

// ─── Main component ─────────────────────────────────────────────────────────
export default function NuevaCombinacion() {
  const navigate  = useNavigate()
  const [loading,   setLoading]   = useState(false)
  const [error,     setError]     = useState('')
  const [clientes,  setClientes]  = useState<Opcion[]>([])
  const [puntos,    setPuntos]    = useState<Opcion[]>([])
  const [materiales,setMateriales]= useState<Opcion[]>([])
  const [plantas,   setPlantas]   = useState<Opcion[]>([])
  const [simInfo,   setSimInfo]   = useState<SimInfo | null | undefined>(undefined)

  const { inicio, fin } = defaultDates()
  const [form, setForm] = useState({
    fk_planta: '', fk_cliente: '', fk_punto_entrega: '', fk_material: '',
    moneda_base: 'MXN', precio_base: '', costo_flete: '',
    periodo_inicio: inicio, periodo_fin: fin,
  })

  useEffect(() => {
    Promise.all([
      api.get('/catalogos/clientes'),
      api.get('/catalogos/materiales'),
      api.get('/catalogos/plantas'),
    ]).then(([cRes, mRes, pRes]) => {
      setClientes(cRes.data); setMateriales(mRes.data); setPlantas(pRes.data)
    }).catch(() => {})
  }, [])

  useEffect(() => {
    if (!form.fk_cliente) { setPuntos([]); return }
    api.get(`/catalogos/puntos-entrega?cliente_id=${form.fk_cliente}`)
      .then(res => setPuntos(res.data)).catch(() => {})
  }, [form.fk_cliente])

  useEffect(() => {
    if (!form.fk_material || !form.fk_planta) { setSimInfo(undefined); return }
    const mat = materiales.find(m => m.id === parseInt(form.fk_material))
    const pla = plantas.find(p => p.id === parseInt(form.fk_planta))
    if (!mat?.codigo || !pla?.codigo) { setSimInfo(undefined); return }
    setSimInfo(undefined)
    api.get('/archivos/simulacion-info', {
      params: { material_codigo: mat.codigo, planta_codigo: pla.codigo }
    }).then(res => setSimInfo(res.data || null)).catch(() => setSimInfo(null))
  }, [form.fk_material, form.fk_planta, materiales, plantas])

  // ── Margin calculations ────────────────────────────────────────────────────
  const costoVar: number | null =
    simInfo && typeof simInfo === 'object' ? (simInfo.costo_variable ?? null) : null

  const precioMinMXN = costoVar != null && costoVar > 0
    ? costoVar / (1 - MARGEN_MIN / 100)
    : null

  const precioBase = parseFloat(form.precio_base) || 0

  const margenActual: number | null =
    form.moneda_base === 'MXN' && precioBase > 0 && costoVar != null && costoVar > 0
      ? ((precioBase - costoVar) / precioBase) * 100
      : null

  const margenOk  = margenActual != null && margenActual >= MARGEN_MIN
  const margenBajo = margenActual != null && margenActual < MARGEN_MIN

  const usarPrecioSugerido = () => {
    if (precioMinMXN == null) return
    setForm(f => ({ ...f, precio_base: precioMinMXN.toFixed(2), moneda_base: 'MXN' }))
  }

  // ── Submit ─────────────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault()

    // Client-side guard — CatalogComboBox fields don't use HTML required
    if (!form.fk_cliente || !form.fk_punto_entrega || !form.fk_material || !form.fk_planta) {
      setError('Completa todos los campos: cliente, punto de entrega, material y planta.')
      return
    }
    if (!form.precio_base || isNaN(parseFloat(form.precio_base))) {
      setError('Ingresa un precio base válido.')
      return
    }

    setLoading(true); setError('')
    try {
      await api.post('/tabla-general/', {
        fk_planta:        parseInt(form.fk_planta),
        fk_cliente:       parseInt(form.fk_cliente),
        fk_punto_entrega: parseInt(form.fk_punto_entrega),
        fk_material:      parseInt(form.fk_material),
        moneda_base:      form.moneda_base,
        precio_base:      parseFloat(form.precio_base),
        costo_flete:      form.costo_flete ? parseFloat(form.costo_flete) : null,
        periodo_inicio:   form.periodo_inicio,
        periodo_fin:      form.periodo_fin,
      })
      navigate('/precios')
    } catch (err) {
      const e = err as { response?: { data?: { detail?: unknown } } }
      const detail = e.response?.data?.detail
      if (Array.isArray(detail)) {
        // FastAPI 422 returns detail as [{msg, loc, type, input}, ...]
        setError(detail.map((d: { msg?: string }) => d.msg ?? 'Error').join(' · '))
      } else if (typeof detail === 'string') {
        setError(detail)
      } else {
        setError('Error al crear la combinación')
      }
    } finally { setLoading(false) }
  }

  // ── Catalog creation helpers ───────────────────────────────────────────────
  const crearCliente = async (codigo: string, nombre: string): Promise<Opcion> => {
    const res = await api.post('/catalogos/clientes', { sold_to_party: codigo, nombre })
    setClientes(prev => [...prev, res.data].sort((a, b) => a.nombre.localeCompare(b.nombre)))
    return res.data
  }
  const crearPunto = async (codigo: string, nombre: string): Promise<Opcion> => {
    const res = await api.post('/catalogos/puntos-entrega', {
      ship_to: codigo, nombre, fk_cliente: parseInt(form.fk_cliente),
    })
    setPuntos(prev => [...prev, res.data].sort((a, b) => a.nombre.localeCompare(b.nombre)))
    return res.data
  }
  const crearMaterial = async (codigo: string, nombre: string): Promise<Opcion> => {
    const res = await api.post('/catalogos/materiales', { codigo_sap: codigo, nombre })
    setMateriales(prev => [...prev, res.data].sort((a, b) => a.nombre.localeCompare(b.nombre)))
    return res.data
  }

  const formatFecha = (iso: string) =>
    new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', year: 'numeric' })
      .format(new Date(iso))

  const fmtMXN = (v: number) =>
    `$${v.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN`

  // ── Styles ─────────────────────────────────────────────────────────────────
  const cardStyle  = { background: 'var(--c-surface)', border: '1px solid var(--c-border)' }
  const inputStyle: React.CSSProperties = {
    background: 'var(--c-surface-2)', border: '1px solid var(--c-border)',
    color: 'var(--c-text-1)', borderRadius: 8, fontSize: 13,
    outline: 'none', width: '100%', padding: '8px 12px',
  }
  const labelStyle  = { fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-3)' }
  const sectionHead = {
    fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-3)',
    borderBottom: '1px solid var(--c-border)', paddingBottom: 12, marginBottom: 16,
  }

  const navbarActions = (
    <>
      <button type="button" onClick={() => navigate('/precios')}
        className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl transition-colors"
        style={{ border: '1px solid var(--c-border)', color: 'var(--c-text-2)', background: 'transparent' }}>
        <ArrowLeft size={14} /> Cancelar
      </button>
      <button form="form-nueva-combinacion" type="submit" disabled={loading}
        className="flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl text-white disabled:opacity-50"
        style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)' }}>
        <Plus size={14} /> {loading ? 'Guardando…' : 'Crear combinación'}
      </button>
    </>
  )

  // ── Simulation left panel content ──────────────────────────────────────────
  const simPanel = () => {
    if (!form.fk_material || !form.fk_planta) {
      return (
        <p className="text-xs leading-relaxed" style={{ color: 'var(--c-text-3)' }}>
          Selecciona material y planta para ver el costo variable de simulación.
        </p>
      )
    }
    if (simInfo === undefined) {
      return (
        <div className="flex flex-col gap-2">
          {[48, 32, 40].map((w, i) => (
            <div key={i} className="h-3 rounded animate-pulse"
              style={{ width: `${w}%`, background: 'var(--c-border)' }} />
          ))}
        </div>
      )
    }
    if (simInfo === null) {
      return (
        <p className="text-xs" style={{ color: 'var(--c-red)', opacity: 0.8 }}>
          Sin datos de simulación para esta combinación material–planta.
        </p>
      )
    }
    return (
      <div className="flex flex-col gap-4 h-full">
        {/* Cost figure */}
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-widest mb-1"
            style={{ color: 'var(--c-text-3)', fontFamily: 'Red Hat Display, sans-serif' }}>
            Costo variable
          </div>
          <div className="text-2xl font-bold leading-none"
            style={{ color: 'var(--c-text-1)', fontFamily: 'Red Hat Display, sans-serif', letterSpacing: '-0.02em' }}>
            {costoVar != null ? fmtMXN(costoVar) : '—'}
          </div>
          <div className="text-[11px] mt-1.5" style={{ color: 'var(--c-text-3)' }}>
            {simInfo.periodo ?? ''}
            {simInfo.fecha_carga ? ` · ${formatFecha(simInfo.fecha_carga)}` : ''}
          </div>
        </div>

        {/* Minimum price suggestion */}
        {precioMinMXN != null && (
          <div className="mt-auto pt-3.5" style={{ borderTop: '1px solid var(--c-border)' }}>
            <div className="text-[10px] font-semibold uppercase tracking-widest mb-2"
              style={{ color: 'var(--c-text-3)', fontFamily: 'Red Hat Display, sans-serif' }}>
              Mínimo {MARGEN_MIN}% margen
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold" style={{ color: 'var(--c-text-1)' }}>
                {fmtMXN(precioMinMXN)}
              </span>
              <button type="button" onClick={usarPrecioSugerido}
                className="flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg transition-all"
                style={{
                  background: 'rgba(79,70,229,0.12)', color: 'var(--c-accent)',
                  border: '1px solid rgba(79,70,229,0.2)', cursor: 'pointer',
                }}>
                <Zap size={10} /> Usar
              </button>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <Layout actions={navbarActions}>
      <form id="form-nueva-combinacion" onSubmit={handleSubmit} className="flex flex-col gap-4">

        {/* ── Combinación ─────────────────────────────────────────────── */}
        <div className="rounded-xl p-5" style={cardStyle}>
          <p className="text-[11px] font-semibold uppercase tracking-widest" style={sectionHead}>
            Combinación
          </p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={labelStyle}>
                Cliente <span className="normal-case font-normal" style={{ color: 'var(--c-text-3)' }}>· Sold To</span>
              </label>
              <CatalogComboBox
                codeLabel="Sold To" options={clientes} value={form.fk_cliente}
                onChange={(id) => setForm(f => ({ ...f, fk_cliente: id, fk_punto_entrega: '' }))}
                onCreate={crearCliente} placeholder="Busca por nombre o Sold To…" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={labelStyle}>
                Punto de entrega <span className="normal-case font-normal" style={{ color: 'var(--c-text-3)' }}>· Ship To</span>
              </label>
              <CatalogComboBox
                codeLabel="Ship To" options={puntos} value={form.fk_punto_entrega}
                onChange={(id) => setForm(f => ({ ...f, fk_punto_entrega: id }))}
                onCreate={crearPunto} disabled={!form.fk_cliente}
                placeholder={form.fk_cliente ? 'Busca por nombre o Ship To…' : 'Selecciona un cliente primero'} />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={labelStyle}>
                Material <span className="normal-case font-normal" style={{ color: 'var(--c-text-3)' }}>· Código SAP</span>
              </label>
              <CatalogComboBox
                codeLabel="Código SAP" options={materiales} value={form.fk_material}
                onChange={(id) => setForm(f => ({ ...f, fk_material: id }))}
                onCreate={crearMaterial} placeholder="Busca por nombre o código SAP…" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={labelStyle}>
                Planta
              </label>
              <select value={form.fk_planta}
                onChange={e => setForm(f => ({ ...f, fk_planta: e.target.value }))}
                style={inputStyle} required>
                <option value="">Selecciona una planta</option>
                {plantas.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </div>
          </div>
        </div>

        {/* ── Precio + Referencia de costo (unified) ──────────────────── */}
        <div className="rounded-xl overflow-hidden" style={cardStyle}>
          <div style={{ display: 'grid', gridTemplateColumns: '256px 1fr' }}>

            {/* Left: cost reference */}
            <div className="p-5 flex flex-col" style={{
              background: 'rgba(79,70,229,0.035)',
              borderRight: '1px solid var(--c-border)',
            }}>
              <p className="text-[11px] font-semibold uppercase tracking-widest mb-4"
                style={{ color: 'var(--c-text-3)', fontFamily: 'Red Hat Display, sans-serif' }}>
                Referencia de costo
              </p>
              {simPanel()}
            </div>

            {/* Right: price inputs */}
            <div className="p-5">
              <p className="text-[11px] font-semibold uppercase tracking-widest" style={sectionHead}>
                Precio
              </p>

              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={labelStyle}>
                    Moneda base
                  </label>
                  <select value={form.moneda_base}
                    onChange={e => setForm(f => ({ ...f, moneda_base: e.target.value }))}
                    style={inputStyle}>
                    <option value="MXN">MXN</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="YEN">YEN</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={labelStyle}>
                    Costo flete <span className="normal-case font-normal">(opcional)</span>
                  </label>
                  <input type="number" step="0.0001" value={form.costo_flete}
                    onChange={e => setForm(f => ({ ...f, costo_flete: e.target.value }))}
                    style={inputStyle} placeholder="0.00" />
                </div>
              </div>

              {/* Price base — full width with margin gauge */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={labelStyle}>
                  Precio base
                </label>
                <input
                  type="number" step="0.0001" value={form.precio_base}
                  onChange={e => setForm(f => ({ ...f, precio_base: e.target.value }))}
                  style={{
                    ...inputStyle,
                    border: margenBajo
                      ? '1px solid rgba(239,68,68,0.55)'
                      : margenOk
                      ? '1px solid rgba(34,197,94,0.45)'
                      : '1px solid var(--c-border)',
                    fontSize: 15,
                    fontWeight: 600,
                    fontFamily: 'Red Hat Display, sans-serif',
                    letterSpacing: '-0.01em',
                  }}
                  placeholder="0.00" required
                />

                {/* Margin gauge */}
                <MarginGauge margen={margenActual} min={MARGEN_MIN} />

                {/* Reference note for non-MXN */}
                {form.moneda_base !== 'MXN' && costoVar != null && precioMinMXN != null && (
                  <div className="mt-2 text-[11px]" style={{ color: 'var(--c-text-3)' }}>
                    Precio mínimo de referencia en MXN: {fmtMXN(precioMinMXN)}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ── Periodo ─────────────────────────────────────────────────── */}
        <div className="rounded-xl p-5" style={cardStyle}>
          <p className="text-[11px] font-semibold uppercase tracking-widest" style={sectionHead}>
            Periodo de vigencia
          </p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={labelStyle}>
                Inicio
              </label>
              <input type="date" value={form.periodo_inicio}
                onChange={e => setForm(f => ({ ...f, periodo_inicio: e.target.value }))}
                style={inputStyle} required />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={labelStyle}>
                Fin
              </label>
              <input type="date" value={form.periodo_fin}
                onChange={e => setForm(f => ({ ...f, periodo_fin: e.target.value }))}
                style={inputStyle} required />
            </div>
          </div>
        </div>

        {error && (
          <div className="px-4 py-3 rounded-xl text-sm"
            style={{ background: 'rgba(242,79,79,0.1)', border: '1px solid rgba(242,79,79,0.2)', color: 'var(--c-red)' }}>
            {error}
          </div>
        )}
      </form>
    </Layout>
  )
}
