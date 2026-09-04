import { useEffect, useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft, Plus, Zap, AlertTriangle, CheckCircle, Package, Check, ClipboardCheck, X, User,
} from 'lucide-react'
import Layout from '../../components/Layout'
import ThemeToggle from '../../components/ThemeToggle'
import CatalogComboBox, { type Opcion } from '../../components/CatalogComboBox'
import api from '../../services/api'
import { useAuthStore } from '../../stores/authStore'

interface SimInfo { costo_variable: number | null; fecha_carga: string | null; periodo: string | null }

interface VendedorYsd {
  match: boolean
  motivo?: string
  personnel_no?: string | null
  name_of_emp?: string | null
  vendedor_id?: number | null
  vendedor_nombre?: string | null
  usuario_encontrado?: boolean
}

const MARGEN_MIN = 25
const MARGEN_MAX = 50

function defaultDates() {
  const hoy = new Date()
  const fin = new Date(hoy)
  fin.setMonth(fin.getMonth() + 3)
  const iso = (d: Date) => d.toISOString().split('T')[0]
  return { inicio: iso(hoy), fin: iso(fin) }
}

function codeKey(val: string | null | undefined): string {
  const s = (val || '').trim()
  if (!s) return ''
  if (/^\d+$/.test(s)) return s.replace(/^0+/, '') || '0'
  return s.toUpperCase()
}

function codesMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const ka = codeKey(a)
  const kb = codeKey(b)
  return !!ka && !!kb && ka === kb
}

function MarginGauge({ margen, min }: { margen: number | null; min: number }) {
  if (margen === null) return null

  const clampedPct = Math.min(Math.max(margen, 0), MARGEN_MAX)
  const fillWidth  = (clampedPct / MARGEN_MAX) * 100
  const threshPct  = (min / MARGEN_MAX) * 100
  const ok = margen >= min

  return (
    <div className="mt-2.5">
      <div className="relative h-1.5 rounded-full overflow-visible"
        style={{ background: 'var(--c-border)' }}>
        <div className="absolute left-0 top-0 h-full rounded-full transition-all duration-200"
          style={{
            width: `${fillWidth}%`,
            background: ok ? '#22c55e' : '#ef4444',
          }} />
        <div className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3 rounded-full"
          style={{
            left: `${threshPct}%`,
            background: 'var(--c-text-3)',
            opacity: 0.5,
          }} />
      </div>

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

function StepDot({ done, active, label, n }: { done: boolean; active: boolean; label: string; n: number }) {
  return (
    <div className="flex items-center gap-2">
      <div
        className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 transition-colors"
        style={{
          background: done ? 'var(--c-accent)' : active ? 'rgba(0,174,142,0.12)' : 'var(--c-surface-2)',
          border: `1px solid ${done || active ? 'var(--c-accent)' : 'var(--c-border)'}`,
          color: done ? '#fff' : active ? 'var(--c-accent)' : 'var(--c-text-3)',
        }}
      >
        {done ? <Check size={11} strokeWidth={3} /> : <span className="text-[10px] font-bold">{n}</span>}
      </div>
      <span
        className="text-[12px] font-medium hidden sm:inline"
        style={{ color: done || active ? 'var(--c-text-1)' : 'var(--c-text-3)' }}
      >
        {label}
      </span>
    </div>
  )
}

interface CreadoInfo {
  id: number
  material: string
  material_codigo: string | null
  cliente: string
  precio_base: string | null
  moneda_base: string
}

export default function NuevaCombinacion() {
  const navigate  = useNavigate()
  const [searchParams] = useSearchParams()
  const rol = useAuthStore(s => s.usuario?.rol)
  const [loading,   setLoading]   = useState(false)
  const [error,     setError]     = useState('')
  const [clientes,  setClientes]  = useState<Opcion[]>([])
  const [puntos,    setPuntos]    = useState<Opcion[]>([])
  const [materiales,setMateriales]= useState<Opcion[]>([])
  const [simInfo,   setSimInfo]   = useState<SimInfo | null | undefined>(undefined)
  const [creado,    setCreado]    = useState<CreadoInfo | null>(null)
  const [vendedorYsd, setVendedorYsd] = useState<VendedorYsd | null>(null)
  const [loadingVendedor, setLoadingVendedor] = useState(false)
  const [prefillDone, setPrefillDone] = useState(false)
  const [prefillLoading, setPrefillLoading] = useState(false)
  const [prefillError, setPrefillError] = useState('')
  const lockMaterialRef = useRef(false)

  const { inicio, fin } = defaultDates()
  const [form, setForm] = useState({
    fk_cliente: '', fk_punto_entrega: '', fk_material: '',
    moneda_base: 'MXN', precio_base: '', costo_flete: '',
    periodo_inicio: inicio, periodo_fin: fin,
  })

  const esVendedor = rol === 'vendedor'

  useEffect(() => {
    api.get('/catalogos/clientes')
      .then(res => setClientes(res.data))
      .catch(() => setClientes([]))
  }, [])

  useEffect(() => {
    if (prefillDone) return
    const clienteId = searchParams.get('cliente_id')
    const puntoId = searchParams.get('punto_id')
    const materialId = searchParams.get('material_id')
    const shipTo = searchParams.get('ship_to')
    const soldTo = searchParams.get('sold_to')
    const materialCode = searchParams.get('material')
    const clienteNombre = searchParams.get('cliente_nombre')
    const puntoNombre = searchParams.get('punto_nombre')
    const materialNombre = searchParams.get('material_nombre')
    const precioRef = searchParams.get('precio_ref')
    const moneda = searchParams.get('moneda')

    const hasPrefill = !!(clienteId || puntoId || materialId || shipTo || materialCode)
    if (!hasPrefill) {
      setPrefillDone(true)
      return
    }

    let cancelled = false
    setPrefillLoading(true)
    setPrefillError('')
    lockMaterialRef.current = true

    ;(async () => {
      try {
        let nextCliente = clienteId || ''
        let nextPunto = puntoId || ''
        let nextMaterial = materialId || ''

        if (shipTo && materialCode) {
          try {
            const res = await api.post('/catalogos/asegurar-desde-cruce', {
              ship_to: shipTo,
              material: materialCode,
              sold_to: soldTo || undefined,
              cliente_nombre: clienteNombre || undefined,
              punto_nombre: puntoNombre || undefined,
              material_nombre: materialNombre || undefined,
            })
            const data = res.data as {
              cliente: Opcion
              punto: Opcion
              material: Opcion
            }
            nextCliente = String(data.cliente.id)
            nextPunto = String(data.punto.id)
            nextMaterial = String(data.material.id)
            if (!cancelled) {
              setClientes(prev => prev.some(c => String(c.id) === nextCliente) ? prev : [...prev, data.cliente])
              setPuntos(prev => prev.some(p => String(p.id) === nextPunto) ? prev : [...prev, data.punto])
              setMateriales(prev => prev.some(m => String(m.id) === nextMaterial) ? prev : [...prev, data.material])
            }
          } catch (err) {
            const e = err as { response?: { status?: number; data?: { detail?: string } } }
            if (e.response?.status === 403) {
              setPrefillError(
                e.response.data?.detail || 'No tienes permiso para crear esta combinación Ship To + Material.',
              )
            }
            // Fallback: resolver por catálogo local
            if (!nextPunto && shipTo) {
              const pts = await api.get('/catalogos/puntos-entrega')
              const hit = (pts.data as Opcion[]).find(p => codesMatch(p.codigo, shipTo))
              if (hit) {
                nextPunto = String(hit.id)
                if (hit.fk_cliente != null) nextCliente = String(hit.fk_cliente)
              }
            }
            if (!nextMaterial && materialCode) {
              const mats = await api.get('/catalogos/materiales')
              const hit = (mats.data as Opcion[]).find(m => codesMatch(m.codigo, materialCode))
              if (hit) nextMaterial = String(hit.id)
            }
            if (!nextCliente && soldTo) {
              const hit = clientes.find(c => codesMatch(c.codigo, soldTo))
              if (hit) nextCliente = String(hit.id)
            }
          }
        } else if (clienteId || puntoId || materialId) {
          // IDs directos: inyectar si faltan en opciones
        }

        if (!cancelled) {
          setForm(f => ({
            ...f,
            fk_cliente: nextCliente || f.fk_cliente,
            fk_punto_entrega: nextPunto || f.fk_punto_entrega,
            fk_material: nextMaterial || f.fk_material,
            precio_base: precioRef || f.precio_base,
            moneda_base: (moneda && ['USD', 'MXN', 'EUR', 'YEN'].includes(moneda))
              ? moneda
              : f.moneda_base,
            costo_flete: f.costo_flete || '0',
          }))
          setPrefillDone(true)
        }
      } catch {
        if (!cancelled) setPrefillDone(true)
      } finally {
        if (!cancelled) {
          setPrefillLoading(false)
          // Liberar candado de material tras cargar opciones
          setTimeout(() => { lockMaterialRef.current = false }, 800)
        }
      }
    })()
    return () => { cancelled = true }
  }, [searchParams, prefillDone])

  useEffect(() => {
    if (!form.fk_cliente) {
      setPuntos([])
      return
    }
    api.get('/catalogos/puntos-entrega', { params: { cliente_id: form.fk_cliente } })
      .then(res => {
        setPuntos(prev => {
          const byId = new Map<string, Opcion>()
          for (const p of [...(res.data as Opcion[]), ...prev]) byId.set(String(p.id), p)
          return Array.from(byId.values())
        })
      })
      .catch(() => setPuntos([]))
  }, [form.fk_cliente])

  useEffect(() => {
    const params: Record<string, number> = {}
    if (esVendedor) {
      if (form.fk_punto_entrega) params.punto_id = parseInt(form.fk_punto_entrega, 10)
      else if (form.fk_cliente) params.cliente_id = parseInt(form.fk_cliente, 10)
    }
    api.get('/catalogos/materiales', { params: Object.keys(params).length ? params : undefined })
      .then(res => {
        setMateriales(prev => {
          const byId = new Map<string, Opcion>()
          for (const m of [...(res.data as Opcion[]), ...prev]) byId.set(String(m.id), m)
          return Array.from(byId.values())
        })
        setForm(f => {
          if (!f.fk_material || lockMaterialRef.current) return f
          const ok = (res.data as Opcion[]).some(m => String(m.id) === String(f.fk_material))
          return ok ? f : { ...f, fk_material: '' }
        })
      })
      .catch(() => setMateriales([]))
  }, [esVendedor, form.fk_cliente, form.fk_punto_entrega])

  useEffect(() => {
    if (!form.fk_material) { setSimInfo(undefined); return }
    const mat = materiales.find(m => m.id === parseInt(form.fk_material))
    if (!mat?.codigo) { setSimInfo(undefined); return }
    setSimInfo(undefined)
    api.get('/archivos/simulacion-info', {
      params: { material_codigo: mat.codigo }
    }).then(res => setSimInfo(res.data || null)).catch(() => setSimInfo(null))
  }, [form.fk_material, materiales])

  useEffect(() => {
    if (!form.fk_punto_entrega || !form.fk_material) {
      setVendedorYsd(null)
      return
    }
    let cancelled = false
    setLoadingVendedor(true)
    api.get('/catalogos/vendedor-ysd', {
      params: {
        punto_id: parseInt(form.fk_punto_entrega, 10),
        material_id: parseInt(form.fk_material, 10),
      },
    })
      .then(res => {
        if (!cancelled) setVendedorYsd(res.data as VendedorYsd)
      })
      .catch(() => {
        if (!cancelled) setVendedorYsd({ match: false, motivo: 'No se pudo consultar el vendedor YSD' })
      })
      .finally(() => {
        if (!cancelled) setLoadingVendedor(false)
      })
    return () => { cancelled = true }
  }, [form.fk_punto_entrega, form.fk_material])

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

  const stepCombinacion = !!(form.fk_cliente && form.fk_punto_entrega && form.fk_material)
  const stepPrecio = !!(form.precio_base && form.costo_flete && !isNaN(parseFloat(form.precio_base)) && !isNaN(parseFloat(form.costo_flete)))
  const stepVigencia = !!(form.periodo_inicio && form.periodo_fin)

  const usarPrecioSugerido = () => {
    if (precioMinMXN == null) return
    setForm(f => ({ ...f, precio_base: precioMinMXN.toFixed(2), moneda_base: 'MXN' }))
  }

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault()

    if (!form.fk_cliente || !form.fk_punto_entrega || !form.fk_material) {
      setError('Completa todos los campos: cliente, punto de entrega y material.')
      return
    }
    if (!form.costo_flete || isNaN(parseFloat(form.costo_flete))) {
      setError('Ingresa un costo de flete válido.')
      return
    }
    if (!form.precio_base || isNaN(parseFloat(form.precio_base))) {
      setError('Ingresa un precio base válido.')
      return
    }

    setLoading(true); setError('')
    try {
      const res = await api.post('/tabla-general/', {
        fk_cliente:       parseInt(form.fk_cliente),
        fk_punto_entrega: parseInt(form.fk_punto_entrega),
        fk_material:      parseInt(form.fk_material),
        moneda_base:      form.moneda_base,
        precio_base:      parseFloat(form.precio_base),
        costo_flete:      form.costo_flete ? parseFloat(form.costo_flete) : null,
        periodo_inicio:   form.periodo_inicio,
        periodo_fin:      form.periodo_fin,
      })
      const data = res.data as CreadoInfo
      setCreado({
        id: data.id,
        material: data.material,
        material_codigo: data.material_codigo,
        cliente: data.cliente,
        precio_base: data.precio_base,
        moneda_base: data.moneda_base,
      })
      window.dispatchEvent(new Event('pendientes-invalidate'))
    } catch (err) {
      const e = err as { response?: { data?: { detail?: unknown } } }
      const detail = e.response?.data?.detail
      if (Array.isArray(detail)) {
        setError(detail.map((d: { msg?: string }) => d.msg ?? 'Error').join(' · '))
      } else if (typeof detail === 'string') {
        setError(detail)
      } else {
        setError('Error al crear la combinación')
      }
    } finally { setLoading(false) }
  }

  const cerrarExito = () => {
    setCreado(null)
    navigate('/precios')
  }

  const irARevisiones = () => {
    setCreado(null)
    navigate('/precios/revisiones')
  }

  const irAlDetalle = () => {
    if (!creado) return
    const id = creado.id
    setCreado(null)
    navigate(`/precios/${id}`)
  }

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

  const cardStyle  = { background: 'var(--c-surface)', border: '1px solid var(--c-border)' }
  const inputStyle: React.CSSProperties = {
    background: 'var(--c-surface-2)', border: '1px solid var(--c-border)',
    color: 'var(--c-text-1)', borderRadius: 8, fontSize: 13,
    outline: 'none', width: '100%', padding: '8px 12px',
  }
  const labelStyle  = { fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-3)' }

  const submitBtn = (
    <button form="form-nueva-combinacion" type="submit" disabled={loading}
      className="flex items-center gap-2 px-4 py-2 text-[13px] font-semibold rounded-lg text-white disabled:opacity-50"
      style={{
        background: '#00ae8e',
        boxShadow: '0 3px 10px rgba(0,174,142,0.35)', border: 'none', cursor: loading ? 'wait' : 'pointer',
      }}>
      <Plus size={14} /> {loading ? 'Enviando…' : 'Crear y enviar a revisión'}
    </button>
  )

  const pageToolbar = (
    <div className="flex flex-wrap items-center gap-3 px-5 py-2.5">
      <div className="flex-shrink-0 min-w-[160px]">
        <p
          className="text-[15px] font-bold leading-tight"
          style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}
        >
          Nueva combinación
        </p>
        <p className="text-[11px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
          Se enviará a revisión al guardar
        </p>
      </div>

      <div className="flex-1 min-w-[200px] flex justify-center">
        <div className="flex items-center gap-3 sm:gap-5">
          <StepDot n={1} done={stepCombinacion} active={!stepCombinacion} label="Combinación" />
          <div className="w-4 sm:w-8 h-px" style={{ background: 'var(--c-border)' }} />
          <StepDot n={2} done={stepPrecio} active={stepCombinacion && !stepPrecio} label="Precio" />
          <div className="w-4 sm:w-8 h-px" style={{ background: 'var(--c-border)' }} />
          <StepDot n={3} done={stepVigencia && stepPrecio} active={stepPrecio && !stepVigencia} label="Vigencia" />
        </div>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
        <button type="button" onClick={() => navigate('/precios')}
          className="flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium rounded-lg transition-colors"
          style={{ border: '1px solid var(--c-border)', color: 'var(--c-text-2)', background: 'transparent', cursor: 'pointer' }}>
          <ArrowLeft size={14} /> Cancelar
        </button>
        {submitBtn}
        <div className="w-px h-5 mx-0.5" style={{ background: 'var(--c-border)' }} />
        <ThemeToggle />
      </div>
    </div>
  )

  const simStrip = () => {
    if (!form.fk_material) {
      return (
        <div className="flex items-center gap-2.5 min-w-0">
          <Package size={14} style={{ color: 'var(--c-accent)', flexShrink: 0 }} />
          <p className="text-[12px]" style={{ color: 'var(--c-text-3)' }}>
            Selecciona un material para ver el costo variable y el precio mínimo sugerido
          </p>
        </div>
      )
    }
    if (simInfo === undefined) {
      return (
        <div className="flex items-center gap-3 w-full">
          {[40, 28, 32].map((w, i) => (
            <div key={i} className="h-3 rounded animate-pulse"
              style={{ width: `${w}%`, background: 'var(--c-border)' }} />
          ))}
        </div>
      )
    }
    if (simInfo === null) {
      return (
        <div className="flex items-center gap-2 min-w-0">
          <AlertTriangle size={14} style={{ color: 'var(--c-red)', flexShrink: 0 }} />
          <p className="text-[12px]" style={{ color: 'var(--c-text-3)' }}>
            Sin costo de simulación para este material — define el precio manualmente
          </p>
        </div>
      )
    }
    return (
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6 w-full">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider mb-0.5" style={{ color: 'var(--c-text-3)' }}>
            Costo variable
          </p>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span
              className="text-[18px] font-bold tabular-nums leading-none"
              style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.02em' }}
            >
              {costoVar != null ? fmtMXN(costoVar) : '—'}
            </span>
            <span className="text-[11px]" style={{ color: 'var(--c-text-3)' }}>
              {simInfo.periodo ?? ''}
              {simInfo.fecha_carga ? ` · ${formatFecha(simInfo.fecha_carga)}` : ''}
            </span>
          </div>
        </div>

        {precioMinMXN != null && (
          <div
            className="flex items-center gap-3 sm:ml-auto flex-shrink-0 rounded-lg px-3 py-2"
            style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}
          >
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--c-text-3)' }}>
                Mín. {MARGEN_MIN}% margen
              </p>
              <p className="text-[13px] font-bold tabular-nums" style={{ color: 'var(--c-text-1)' }}>
                {fmtMXN(precioMinMXN)}
              </p>
            </div>
            <button
              type="button"
              onClick={usarPrecioSugerido}
              className="flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg"
              style={{
                background: 'rgba(0,174,142,0.12)',
                color: 'var(--c-accent)',
                border: '1px solid rgba(0,174,142,0.2)',
                cursor: 'pointer',
              }}
            >
              <Zap size={10} /> Usar
            </button>
          </div>
        )}
      </div>
    )
  }

  const exitoModal = creado && createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4"
      style={{ background: 'rgba(15, 23, 42, 0.45)' }}
      onClick={cerrarExito}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-[420px] rounded-2xl overflow-hidden"
        style={{
          background: 'var(--c-surface)',
          border: '1px solid var(--c-border)',
          boxShadow: '0 24px 48px rgba(0,0,0,0.22)',
        }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 px-5 pt-5 pb-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.25)' }}
          >
            <CheckCircle size={18} style={{ color: '#16a34a' }} />
          </div>
          <div className="flex-1 min-w-0 pt-0.5">
            <h2
              className="text-[15px] font-bold leading-tight"
              style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)' }}
            >
              Combinación creada
            </h2>
            <p className="text-[13px] mt-1.5 leading-relaxed" style={{ color: 'var(--c-text-3)' }}>
              Se registró y quedó en <strong style={{ color: 'var(--c-text-1)' }}>pendiente de revisión</strong> para el administrador.
            </p>
          </div>
          <button
            type="button"
            onClick={cerrarExito}
            className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--c-text-3)' }}
            aria-label="Cerrar"
          >
            <X size={14} />
          </button>
        </div>

        <div className="mx-5 mb-4 rounded-xl px-3.5 py-3" style={{ background: 'var(--c-surface-2)', border: '1px solid var(--c-border)' }}>
          <p className="text-[13px] font-semibold truncate" style={{ color: 'var(--c-text-1)' }}>
            {creado.material}
          </p>
          <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--c-text-3)' }}>
            #{creado.id}
            {creado.material_codigo ? ` · ${creado.material_codigo}` : ''}
            {' · '}{creado.cliente}
          </p>
          <p className="text-[12px] font-semibold tabular-nums mt-1.5" style={{ color: 'var(--c-text-2)' }}>
            {creado.precio_base
              ? `${parseFloat(creado.precio_base).toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${creado.moneda_base}`
              : creado.moneda_base}
          </p>
        </div>

        <div
          className="flex flex-wrap items-center justify-end gap-2 px-5 py-4"
          style={{ borderTop: '1px solid var(--c-border)', background: 'var(--c-surface-2)' }}
        >
          <button
            type="button"
            onClick={irAlDetalle}
            className="text-[12px] font-semibold px-3.5 py-2 rounded-lg"
            style={{
              background: 'var(--c-surface)',
              border: '1px solid var(--c-border)',
              color: 'var(--c-text-2)',
              cursor: 'pointer',
            }}
          >
            Ver detalle
          </button>
          {rol === 'administrador' && (
            <button
              type="button"
              onClick={irARevisiones}
              className="flex items-center gap-1.5 text-[12px] font-semibold px-3.5 py-2 rounded-lg text-white"
              style={{ background: '#d97706', border: 'none', cursor: 'pointer' }}
            >
              <ClipboardCheck size={13} /> Ir a revisiones
            </button>
          )}
          <button
            type="button"
            onClick={cerrarExito}
            className="text-[12px] font-semibold px-3.5 py-2 rounded-lg text-white"
            style={{
              background: '#00ae8e',
              border: 'none',
              cursor: 'pointer',
            }}
          >
            Listo
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )

  return (
    <Layout hideNavbar toolbar={pageToolbar}>
      {exitoModal}
      <form id="form-nueva-combinacion" onSubmit={handleSubmit} className="max-w-5xl mx-auto">
        <div className="flex flex-col gap-3">

          {/* Combinación + referencia de costo */}
          <div className="rounded-xl overflow-hidden" style={cardStyle}>
            <div className="px-4 pt-4 pb-3">
              <p className="text-[11px] font-semibold uppercase tracking-widest mb-3"
                style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-3)' }}>
                Combinación
              </p>
              {prefillLoading && (
                <p className="text-[12px] mb-3" style={{ color: 'var(--c-accent)' }}>
                  Cargando datos del cruce YSD…
                </p>
              )}
              {prefillError && (
                <div
                  className="flex items-start gap-2 text-[12px] mb-3 px-3 py-2 rounded-lg"
                  style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: 'var(--c-text-1)' }}
                >
                  <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" style={{ color: '#ef4444' }} />
                  <span>{prefillError}</span>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={labelStyle}>
                    Cliente <span className="normal-case font-normal" style={{ color: 'var(--c-text-3)' }}>· Sold To</span>
                  </label>
                  <CatalogComboBox
                    codeLabel="Sold To" options={clientes} value={form.fk_cliente}
                    onChange={(id) => setForm(f => ({ ...f, fk_cliente: id, fk_punto_entrega: '', fk_material: '' }))}
                    onCreate={esVendedor ? undefined : crearCliente}
                    placeholder={esVendedor ? 'Tus clientes asignados…' : 'Busca por nombre o Sold To…'} />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={labelStyle}>
                    Punto de entrega <span className="normal-case font-normal" style={{ color: 'var(--c-text-3)' }}>· Ship To</span>
                  </label>
                  <CatalogComboBox
                    codeLabel="Ship To" options={puntos} value={form.fk_punto_entrega}
                    onChange={(id) => setForm(f => ({ ...f, fk_punto_entrega: id, fk_material: '' }))}
                    onCreate={esVendedor ? undefined : crearPunto}
                    disabled={!form.fk_cliente}
                    placeholder={form.fk_cliente
                      ? (esVendedor ? 'Tus Ship To asignados…' : 'Busca por nombre o Ship To…')
                      : 'Selecciona un cliente primero'} />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={labelStyle}>
                    Material <span className="normal-case font-normal" style={{ color: 'var(--c-text-3)' }}>· Código SAP</span>
                  </label>
                  <CatalogComboBox
                    codeLabel="Código SAP" options={materiales} value={form.fk_material}
                    onChange={(id) => setForm(f => ({ ...f, fk_material: id }))}
                    onCreate={esVendedor ? undefined : crearMaterial}
                    placeholder={esVendedor ? 'Tus materiales asignados…' : 'Busca por nombre o código SAP…'} />
                </div>
              </div>
              {esVendedor && (
                <p className="text-[11px] mt-2.5" style={{ color: 'var(--c-text-3)' }}>
                  Solo ves clientes, Ship To y materiales de tu cruce YSD549 ↔ YSD499.
                </p>
              )}
            </div>

            {(form.fk_punto_entrega && form.fk_material) && (
              <div
                className="px-4 py-2.5 flex items-start gap-2.5"
                style={{
                  borderTop: '1px solid var(--c-border)',
                  background: vendedorYsd?.match
                    ? 'rgba(5,150,105,0.06)'
                    : 'rgba(217,119,6,0.06)',
                }}
              >
                <User
                  size={14}
                  className="mt-0.5 flex-shrink-0"
                  style={{ color: vendedorYsd?.match ? '#059669' : '#d97706' }}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--c-text-3)' }}>
                    Vendedor (YSD549 ↔ YSD499)
                  </p>
                  {loadingVendedor ? (
                    <p className="text-[12px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>Buscando coincidencia…</p>
                  ) : vendedorYsd?.match ? (
                    <p className="text-[12px] mt-0.5 font-semibold" style={{ color: 'var(--c-text-1)' }}>
                      {vendedorYsd.vendedor_nombre || '—'}
                      {vendedorYsd.personnel_no ? (
                        <span className="font-normal" style={{ color: 'var(--c-text-3)' }}>
                          {' · '}{vendedorYsd.personnel_no}
                        </span>
                      ) : null}
                      {!vendedorYsd.usuario_encontrado && (
                        <span className="font-normal" style={{ color: '#d97706' }}>
                          {' · '}sin usuario en el sistema (importa YSD499)
                        </span>
                      )}
                    </p>
                  ) : (
                    <p className="text-[12px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
                      {vendedorYsd?.motivo || 'Sin coincidencia Ship To + Material entre YSD549 y YSD499'}
                    </p>
                  )}
                </div>
              </div>
            )}

            <div
              className="px-4 py-3"
              style={{
                borderTop: '1px solid var(--c-border)',
                background: 'rgba(0,174,142,0.03)',
              }}
            >
              <p className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--c-text-3)' }}>
                Referencia de costo
              </p>
              {simStrip()}
            </div>
          </div>

          {/* Precio + vigencia */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl p-4" style={cardStyle}>
              <p className="text-[11px] font-semibold uppercase tracking-widest mb-3"
                style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-3)' }}>
                Precio
              </p>

              <div className="grid grid-cols-2 gap-3 mb-3">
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
                    Costo flete
                  </label>
                  <input type="number" step="0.0001" value={form.costo_flete}
                    onChange={e => setForm(f => ({ ...f, costo_flete: e.target.value }))}
                    style={inputStyle} placeholder="0.00" required />
                </div>
              </div>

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
                <MarginGauge margen={margenActual} min={MARGEN_MIN} />
                {form.moneda_base !== 'MXN' && costoVar != null && precioMinMXN != null && (
                  <div className="mt-2 text-[11px]" style={{ color: 'var(--c-text-3)' }}>
                    Precio mínimo de referencia en MXN: {fmtMXN(precioMinMXN)}
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl p-4 flex flex-col" style={cardStyle}>
              <p className="text-[11px] font-semibold uppercase tracking-widest mb-3"
                style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-3)' }}>
                Periodo de vigencia
              </p>
              <div className="grid grid-cols-2 gap-3">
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
              {form.periodo_inicio && form.periodo_fin && (
                <p className="text-[11px] mt-auto pt-3" style={{ color: 'var(--c-text-3)' }}>
                  {formatFecha(form.periodo_inicio)} → {formatFecha(form.periodo_fin)}
                </p>
              )}
            </div>
          </div>

          {error && (
            <div className="px-4 py-3 rounded-xl text-sm"
              style={{ background: 'rgba(242,79,79,0.1)', border: '1px solid rgba(242,79,79,0.2)', color: 'var(--c-red)' }}>
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1 pb-1 md:hidden">
            <button type="button" onClick={() => navigate('/precios')}
              className="flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium rounded-lg"
              style={{ border: '1px solid var(--c-border)', color: 'var(--c-text-2)', background: 'transparent', cursor: 'pointer' }}>
              Cancelar
            </button>
            {submitBtn}
          </div>
        </div>
      </form>
    </Layout>
  )
}
