import { useEffect, useMemo, useState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import api from '../services/api'
import { useAuthStore } from '../stores/authStore'
import MonthPicker from './MonthPicker'
import HistorialTiposCambioModal from './HistorialTiposCambioModal'

interface TipoCambio {
  id: number
  periodo: string
  moneda: string
  tasa: string
}

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
const MONEDAS = ['USD', 'EUR', 'YEN'] as const
type Moneda = (typeof MONEDAS)[number]
const PERIODO_TC_KEY = 'tipos-cambio-periodo'

const currencyFlagCode: Record<string, string> = {
  USD: 'us', EUR: 'eu', YEN: 'jp',
}

function periodoSortKey(periodo: string): number {
  const [mes, anio] = periodo.split(' ')
  const m = MESES.indexOf(mes)
  const y = parseInt(anio, 10) || 0
  return y * 12 + (m >= 0 ? m : 0)
}

function periodoActual(): string {
  const now = new Date()
  return `${MESES[now.getMonth()]} ${now.getFullYear()}`
}

function loadPeriodoGuardado(): string {
  try {
    return localStorage.getItem(PERIODO_TC_KEY) || periodoActual()
  } catch {
    return periodoActual()
  }
}

function savePeriodoGuardado(periodo: string) {
  try {
    localStorage.setItem(PERIODO_TC_KEY, periodo)
  } catch { /* ignore */ }
}

function ratesForPeriodo(rows: TipoCambio[], periodo: string): Record<string, string> {
  const byMoneda = new Map(
    rows.filter(r => r.periodo === periodo).map(r => [r.moneda, r.tasa])
  )
  const out: Record<string, string> = {}
  for (const m of MONEDAS) {
    out[m] = byMoneda.has(m) ? String(byMoneda.get(m)) : ''
  }
  return out
}

function periodoConTasas(rows: TipoCambio[], preferido: string): string {
  const tiene = (p: string) => MONEDAS.some(m => ratesForPeriodo(rows, p)[m])
  if (tiene(preferido)) return preferido
  const periodos = [...new Set(rows.map(r => r.periodo))]
    .filter(tiene)
    .sort((a, b) => periodoSortKey(b) - periodoSortKey(a))
  return periodos[0] || preferido
}

function fmtDisplay(tasa: string) {
  const n = parseFloat(tasa)
  if (Number.isNaN(n)) return tasa
  return n >= 10 ? n.toFixed(2) : n.toFixed(4).replace(/\.?0+$/, '') || '0'
}

interface Cache {
  rows: TipoCambio[]
  fetchedAt: number
}

let cache: Cache | null = null

export function invalidateTiposCambioCache() {
  cache = null
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('tipos-cambio-invalidate'))
  }
}

export default function TiposCambioNav() {
  const token = useAuthStore(s => s.token)
  const rol = useAuthStore(s => s.usuario?.rol)
  const puedeEditar = rol === 'administrador' || rol === 'actualizador_simulacion'

  const [rows, setRows] = useState<TipoCambio[]>(cache?.rows ?? [])
  const [periodo, setPeriodo] = useState(() => loadPeriodoGuardado())
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    ratesForPeriodo(cache?.rows ?? [], loadPeriodoGuardado())
  )
  const [saving, setSaving] = useState(false)
  const [okFlash, setOkFlash] = useState(false)
  const [error, setError] = useState('')
  const [historialMoneda, setHistorialMoneda] = useState<Moneda | null>(null)
  const [loaded, setLoaded] = useState(!!cache)

  const openHistorial = (m: Moneda) => setHistorialMoneda(m)

  const applyRows = (data: TipoCambio[], preferido?: string) => {
    const base = preferido ?? loadPeriodoGuardado()
    const p = periodoConTasas(data, base)
    savePeriodoGuardado(p)
    setRows(data)
    setPeriodo(p)
    setDraft(ratesForPeriodo(data, p))
    setLoaded(true)
  }

  useEffect(() => {
    if (!token) return
    let cancelled = false

    const load = (force = false) => {
      const preferido = loadPeriodoGuardado()
      if (!force && cache && Date.now() - cache.fetchedAt < 5 * 60_000) {
        if (!cancelled) applyRows(cache.rows, preferido)
        return
      }
      api.get('/tipos-cambio/')
        .then(res => {
          if (cancelled) return
          const data = res.data as TipoCambio[]
          cache = { rows: data, fetchedAt: Date.now() }
          applyRows(data, preferido)
        })
        .catch(() => {
          if (!cancelled) setLoaded(true)
        })
    }

    load()
    const onInvalidate = () => load(true)
    window.addEventListener('tipos-cambio-invalidate', onInvalidate)
    return () => {
      cancelled = true
      window.removeEventListener('tipos-cambio-invalidate', onInvalidate)
    }
  }, [token])

  const original = useMemo(() => ratesForPeriodo(rows, periodo), [rows, periodo])

  const periodosDisponibles = useMemo(
    () => [...new Set(rows.map(r => r.periodo).filter(Boolean))],
    [rows],
  )
  const dirty = puedeEditar && MONEDAS.some(m => (draft[m] || '') !== (original[m] || ''))
  const ratesReadonly = MONEDAS
    .map(m => ({ moneda: m, tasa: original[m] }))
    .filter(r => r.tasa)

  const handlePeriodo = (p: string) => {
    setPeriodo(p)
    savePeriodoGuardado(p)
    setDraft(ratesForPeriodo(rows, p))
    setError('')
    setOkFlash(false)
  }

  const handleGuardar = async () => {
    if (!puedeEditar) return
    setSaving(true)
    setError('')
    setOkFlash(false)
    try {
      await Promise.all(
        MONEDAS.map(m =>
          api.post('/tipos-cambio/', {
            periodo,
            moneda: m,
            tasa: parseFloat(draft[m] || '0') || 0,
          })
        )
      )
      const res = await api.get('/tipos-cambio/')
      const data = res.data as TipoCambio[]
      cache = { rows: data, fetchedAt: Date.now() }
      const actual = periodoActual()
      savePeriodoGuardado(actual)
      setRows(data)
      setPeriodo(actual)
      setDraft(ratesForPeriodo(data, actual))
      setOkFlash(true)
      window.setTimeout(() => setOkFlash(false), 1800)
      invalidateTiposCambioCache()
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } } }
      setError(e.response?.data?.detail || 'Error al guardar')
    } finally {
      setSaving(false)
    }
  }

  if (!token || !loaded) return null
  if (!puedeEditar && ratesReadonly.length === 0 && rows.length === 0) return null

  const historialModal = (
    <HistorialTiposCambioModal
      open={historialMoneda != null}
      monedaInicial={historialMoneda ?? 'USD'}
      rows={rows}
      onClose={() => setHistorialMoneda(null)}
    />
  )

  if (!puedeEditar) {
    if (ratesReadonly.length === 0) return null
    return (
      <>
        <div
          className="hidden md:flex items-center gap-1.5 max-w-[min(520px,42vw)] overflow-x-auto"
          title={`Tipos de cambio · ${periodo}`}
          style={{ scrollbarWidth: 'none' }}
        >
          <MonthPicker
            value={periodo}
            onChange={handlePeriodo}
            compact
            availablePeriods={periodosDisponibles}
            style={{
              fontSize: 10,
              borderRadius: 6,
              border: '1px solid var(--c-border)',
            }}
          />
          {ratesReadonly.map(r => (
            <button
              key={r.moneda}
              type="button"
              onClick={() => openHistorial(r.moneda as Moneda)}
              className="flex items-center gap-1.5 px-1.5 py-0.5 rounded-md flex-shrink-0 transition-opacity"
              title={`Historial ${r.moneda}`}
              style={{
                background: 'var(--c-surface-2)',
                border: '1px solid var(--c-border)',
                cursor: 'pointer',
              }}
              onMouseEnter={e => { e.currentTarget.style.opacity = '0.85' }}
              onMouseLeave={e => { e.currentTarget.style.opacity = '1' }}
            >
              <span
                className={`fi fi-${currencyFlagCode[r.moneda]}`}
                style={{ fontSize: 12, borderRadius: 2, lineHeight: 1 }}
              />
              <span
                className="text-[11px] font-semibold tabular-nums"
                style={{ color: 'var(--c-text-1)', fontFamily: 'Red Hat Display, sans-serif' }}
              >
                {fmtDisplay(r.tasa)}
              </span>
            </button>
          ))}
        </div>
        {historialModal}
      </>
    )
  }

  return (
    <>
      <div
        className="hidden md:flex items-center gap-1 overflow-x-auto"
        title={error || `Tipos de cambio · ${periodo}`}
        style={{ scrollbarWidth: 'none' }}
      >
        <MonthPicker
          value={periodo}
          onChange={handlePeriodo}
          compact
          availablePeriods={periodosDisponibles}
          style={{
            fontSize: 10,
            borderRadius: 6,
            border: '1px solid var(--c-border)',
          }}
        />

        {MONEDAS.map(m => {
          const val = draft[m] ?? ''
          const inputW = `${Math.max(2.5, Math.min(5.5, val.length + 0.8))}ch`
          return (
            <div
              key={m}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md flex-shrink-0"
              style={{
                background: 'var(--c-surface-2)',
                border: `1px solid ${dirty && draft[m] !== original[m] ? 'var(--c-accent)' : 'var(--c-border)'}`,
                width: 'fit-content',
              }}
            >
              <button
                type="button"
                onClick={() => openHistorial(m)}
                title={`Historial ${m}`}
                className="inline-flex items-center"
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', lineHeight: 1 }}
              >
                <span
                  className={`fi fi-${currencyFlagCode[m]}`}
                  style={{ fontSize: 11, borderRadius: 2, lineHeight: 1, flexShrink: 0 }}
                />
              </button>
              <input
                type="text"
                inputMode="decimal"
                value={val}
                onChange={e => {
                  const next = e.target.value.replace(/[^\d.]/g, '')
                  setDraft(d => ({ ...d, [m]: next }))
                  setOkFlash(false)
                  setError('')
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter' && dirty && !saving) handleGuardar()
                }}
                className="text-[11px] font-semibold tabular-nums"
                style={{
                  width: inputW,
                  minWidth: '2.5ch',
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--c-text-1)',
                  fontFamily: 'Red Hat Display, sans-serif',
                  padding: 0,
                  lineHeight: 1.2,
                }}
                title={m}
              />
            </div>
          )
        })}

        {(dirty || saving || okFlash) && (
          <button
            type="button"
            onClick={handleGuardar}
            disabled={saving || !dirty}
            title={error || (okFlash ? 'Guardado' : 'Guardar tipos de cambio')}
            className="w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0 transition-all"
            style={{
              background: okFlash ? 'rgba(34,197,94,0.15)' : dirty ? 'var(--c-accent)' : 'var(--c-surface-2)',
              border: `1px solid ${okFlash ? 'rgba(34,197,94,0.35)' : dirty ? 'var(--c-accent)' : 'var(--c-border)'}`,
              color: okFlash ? '#16a34a' : dirty ? '#fff' : 'var(--c-text-3)',
              cursor: saving || !dirty ? 'default' : 'pointer',
              opacity: saving ? 0.7 : 1,
            }}
          >
            {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
          </button>
        )}
      </div>
      {historialModal}
    </>
  )
}
