import { useEffect, useMemo, useState, useCallback, useRef } from 'react'
import { Minus, BarChart2, ArrowUp, ArrowDown, ChevronLeft, ChevronRight, ChevronUp, ChevronDown as ChevronDownIcon, ChevronsUpDown, X, Columns3, Package, Equal, List, CircleDollarSign } from 'lucide-react'
import Layout from '../../components/Layout'
import ThemeToggle from '../../components/ThemeToggle'
import CompactFileUpload from '../../components/CompactFileUpload'
import MonthPicker from '../../components/MonthPicker'
import TableScroll from '../../components/TableScroll'
import TendenciasCostoView from '../../components/TendenciasCostoView'
import ColumnFilterChips from '../../components/ColumnFilterChips'
import { useColumnFilters } from '../../hooks/useColumnFilters'
import { SimulacionSmartSearch } from '../../components/Navbar'
import api from '../../services/api'
import { useAuthStore } from '../../stores/authStore'
import { useSimulacionFilterStore } from '../../stores/simulacionFilterStore'
import { useSortPrefs } from '../../hooks/useSortPrefs'

type SimColId =
  | 'material_raw' | 'material_descripcion' | 'val_class' | 'val_class_descrip'
  | 'pro_type' | 'pro_type_descrip' | 'planta_raw' | 'base_unit' | 'total_stock'
  | 'fixed_cost_actual' | 'variable_cost_actual' | 'full_cost_actual'
  | 'fixed_cost_esperado' | 'costo_variable_esperado' | 'costo_total_esperado'
  | 'var_variable'

type SimSortKey = SimColId | 'variacion_pct'

const COLS: { id: SimColId; label: string; group: 'base' | 'actual' | 'expected' | 'var'; align?: 'left' | 'right' }[] = [
  { id: 'material_raw',            label: 'Material',               group: 'base' },
  { id: 'material_descripcion',    label: 'Material description',   group: 'base' },
  { id: 'val_class',               label: 'Val Class',              group: 'base' },
  { id: 'val_class_descrip',       label: 'Val Class Descrip',      group: 'base' },
  { id: 'pro_type',                label: 'Pro. Type',              group: 'base' },
  { id: 'pro_type_descrip',        label: 'Pro. Type Descrip',      group: 'base' },
  { id: 'planta_raw',              label: 'Plant',                  group: 'base' },
  { id: 'base_unit',               label: 'Base Unit of Measure',   group: 'base' },
  { id: 'total_stock',             label: 'Total Stock',            group: 'base', align: 'right' },
  { id: 'fixed_cost_actual',       label: 'Fixed Cost (Actual)',    group: 'actual', align: 'right' },
  { id: 'variable_cost_actual',    label: 'Variable Cost (Actual)', group: 'actual', align: 'right' },
  { id: 'full_cost_actual',        label: 'Full Cost (Actual)',     group: 'actual', align: 'right' },
  { id: 'fixed_cost_esperado',     label: 'Fixed Cost (Expected)',  group: 'expected', align: 'right' },
  { id: 'costo_variable_esperado', label: 'Variable Cost (Expected)', group: 'expected', align: 'right' },
  { id: 'costo_total_esperado',    label: 'Full Cost (Expected)',   group: 'expected', align: 'right' },
  { id: 'var_variable',            label: 'Var Variable',           group: 'var', align: 'right' },
]

const DEFAULT_VISIBLE: SimColId[] = COLS.map(c => c.id)
const PERIODO_STORAGE_KEY = 'simulacion-periodo'
const MESES_SIM = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

function periodoActualSim(): string {
  const now = new Date()
  return `${MESES_SIM[now.getMonth()]} ${now.getFullYear()}`
}

function savePeriodoSim(periodo: string) {
  try {
    localStorage.setItem(PERIODO_STORAGE_KEY, periodo)
  } catch { /* ignore */ }
}

function useColumnPrefs(userId: number | undefined) {
  const key = userId ? `simulacion_cols_${userId}` : null

  const [visible, setVisible] = useState<SimColId[]>(() => {
    if (!key) return DEFAULT_VISIBLE
    try {
      const saved = localStorage.getItem(key)
      if (saved) {
        const parsed = JSON.parse(saved) as SimColId[]
        const valid = parsed.filter(id => COLS.some(c => c.id === id))
        if (valid.length > 0) return valid
      }
    } catch { /* ignore */ }
    return DEFAULT_VISIBLE
  })

  const loaded = useRef(false)
  useEffect(() => {
    if (!key || loaded.current) return
    loaded.current = true
    try {
      const saved = localStorage.getItem(key)
      if (saved) {
        const parsed = JSON.parse(saved) as SimColId[]
        const valid = parsed.filter(id => COLS.some(c => c.id === id))
        if (valid.length > 0) setVisible(valid)
      }
    } catch { /* ignore */ }
  }, [key])

  const toggle = (id: SimColId) => {
    setVisible(prev => {
      const next = prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
      const result = next.length === 0 ? prev : next
      if (key) localStorage.setItem(key, JSON.stringify(result))
      return result
    })
  }

  return { visible, toggle }
}

function SortIcon({ col, sortKey, sortDir }: { col: SimSortKey; sortKey: SimSortKey | null; sortDir: 'asc' | 'desc' }) {
  if (sortKey !== col) return <ChevronsUpDown size={11} className="ml-1 inline opacity-25" />
  return sortDir === 'asc'
    ? <ChevronUp size={11} className="ml-1 inline" style={{ color: 'var(--c-accent)' }} />
    : <ChevronDownIcon size={11} className="ml-1 inline" style={{ color: 'var(--c-accent)' }} />
}

interface Registro {
  id: number; llave_sap: string; material_raw: string | null
  material_descripcion: string | null
  val_class: string | null; val_class_descrip: string | null
  pro_type: string | null; pro_type_descrip: string | null
  planta_raw: string | null; base_unit: string | null
  periodo: string | null; total_stock: number | null
  fixed_cost_actual: number | null; variable_cost_actual: number | null; full_cost_actual: number | null
  fixed_cost_esperado: number | null
  costo_variable_esperado: number | null; costo_total_esperado: number | null
  var_variable: number | null
  fecha_carga: string | null; anterior_periodo: string | null
  anterior_costo_variable: number | null; variacion_pct: number | null
  tendencia: 'sube' | 'baja' | 'igual' | null
}

interface SimResponse {
  periodos: string[]; periodo_activo: string | null; anterior_periodo: string | null
  registros: Registro[]; total: number; paginas: number; pagina: number; limit: number
}

const PAGE_SIZE = 50

const FILTERABLE_COLS: SimColId[] = COLS.map(c => c.id)
const SIM_COL_LABELS = Object.fromEntries(COLS.map(c => [c.id, c.label])) as Record<SimColId, string>

const fmt = (v: number | null) =>
  v == null ? '—' : `$${v.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const fmtNum = (v: number | null) =>
  v == null ? '—' : v.toLocaleString('es-MX', { maximumFractionDigits: 0 })
const fmtPct = (v: number | null) =>
  v == null ? '—' : `${v.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`

function getSimColValues(r: Registro, col: SimColId): string[] {
  const v = (s: string | null | undefined) => (s ? [s] : [])
  switch (col) {
    case 'material_raw': return v(r.material_raw)
    case 'material_descripcion': return v(r.material_descripcion)
    case 'val_class': return v(r.val_class)
    case 'val_class_descrip': return v(r.val_class_descrip)
    case 'pro_type': return v(r.pro_type)
    case 'pro_type_descrip': return v(r.pro_type_descrip)
    case 'planta_raw': return v(r.planta_raw)
    case 'base_unit': return v(r.base_unit)
    case 'total_stock': return r.total_stock != null ? [fmtNum(r.total_stock)] : []
    case 'fixed_cost_actual': return r.fixed_cost_actual != null ? [fmt(r.fixed_cost_actual)] : []
    case 'variable_cost_actual': return r.variable_cost_actual != null ? [fmt(r.variable_cost_actual)] : []
    case 'full_cost_actual': return r.full_cost_actual != null ? [fmt(r.full_cost_actual)] : []
    case 'fixed_cost_esperado': return r.fixed_cost_esperado != null ? [fmt(r.fixed_cost_esperado)] : []
    case 'costo_variable_esperado': return r.costo_variable_esperado != null ? [fmt(r.costo_variable_esperado)] : []
    case 'costo_total_esperado': return r.costo_total_esperado != null ? [fmt(r.costo_total_esperado)] : []
    case 'var_variable': return r.var_variable != null ? [fmt(r.var_variable)] : []
  }
}

function TendenciaChip({ row }: { row: Registro }) {
  if (!row.tendencia) return <span style={{ color: 'var(--c-text-3)', fontSize: 11 }}>—</span>
  if (row.tendencia === 'igual') {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
        style={{ background: 'rgba(148,163,184,0.12)', color: 'var(--c-text-3)' }}>
        <Minus size={9} /> 0%
      </span>
    )
  }
  const sube = row.tendencia === 'sube'
  const pct  = row.variacion_pct != null ? Math.abs(row.variacion_pct).toFixed(1) : '—'
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
      style={{ background: sube ? 'rgba(239,68,68,0.1)' : 'rgba(34,197,94,0.1)', color: sube ? '#ef4444' : '#22c55e' }}>
      {sube ? <ArrowUp size={9} /> : <ArrowDown size={9} />}
      {pct}%
    </span>
  )
}

function StatCard({
  label,
  value,
  sub,
  color,
  icon: Icon,
  active,
  onClick,
}: {
  label: string
  value: number
  sub?: string
  color: string
  icon: React.ComponentType<{ size?: number; color?: string }>
  active?: boolean
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="px-3 py-2 relative overflow-hidden text-left transition-all w-full"
      style={{
        background: active ? `${color}10` : 'var(--c-surface)',
        border: `1px solid ${active ? color : 'var(--c-border)'}`,
        borderRadius: 12,
        boxShadow: active ? `0 0 0 2px ${color}20` : 'var(--c-card-shadow)',
        cursor: onClick ? 'pointer' : 'default',
      }}
      onMouseEnter={e => {
        if (!onClick || active) return
        ;(e.currentTarget as HTMLButtonElement).style.borderColor = color
        ;(e.currentTarget as HTMLButtonElement).style.background = `${color}08`
      }}
      onMouseLeave={e => {
        if (!onClick || active) return
        ;(e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--c-border)'
        ;(e.currentTarget as HTMLButtonElement).style.background = 'var(--c-surface)'
      }}
    >
      <div
        className="absolute top-0 right-0 w-10 h-10 rounded-full -translate-y-4 translate-x-4 pointer-events-none"
        style={{ background: `${color}08` }}
      />
      <div className="flex items-center gap-2.5">
        <div
          className="w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0"
          style={{ background: `${color}12`, border: `1px solid ${color}20` }}
        >
          <Icon size={13} color={color} />
        </div>
        <div className="flex items-baseline gap-1.5 min-w-0 flex-1">
          <p
            className="text-lg font-bold leading-none flex-shrink-0"
            style={{ fontFamily: 'Red Hat Display, sans-serif', color, letterSpacing: '-0.03em' }}
          >
            {value.toLocaleString()}
          </p>
          <p className="text-[11px] font-semibold truncate leading-none" style={{ color: 'var(--c-text-3)' }}>
            {label}
          </p>
          {sub && (
            <span
              className="text-[9px] font-bold uppercase tracking-wide truncate ml-auto flex-shrink-0"
              style={{ color }}
            >
              {sub}
            </span>
          )}
        </div>
      </div>
    </button>
  )
}

const TENDENCIA_CARD: Record<string, { value: string; display: string }> = {
  sube:      { value: 'sube',      display: '↑ Precio subió' },
  baja:      { value: 'baja',      display: '↓ Precio bajó' },
  igual:     { value: 'igual',     display: '= Sin cambio' },
  sin_datos: { value: 'sin_datos', display: '— Sin comparativa' },
}

function cellValue(r: Registro, id: SimColId, sube: boolean, baja: boolean) {
  switch (id) {
    case 'material_raw':
      return (
        <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded"
          style={{ background: 'rgba(0,174,142,0.08)', color: 'var(--c-accent)' }}>
          {r.material_raw || '—'}
        </span>
      )
    case 'material_descripcion':
      return (
        <span className="text-xs font-medium block" style={{ color: 'var(--c-text-1)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.material_descripcion || undefined}>
          {r.material_descripcion || '—'}
        </span>
      )
    case 'val_class':
      return <span className="text-[11px] font-mono" style={{ color: 'var(--c-text-2)' }}>{r.val_class || '—'}</span>
    case 'val_class_descrip':
      return (
        <span className="text-xs block" style={{ color: 'var(--c-text-2)', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.val_class_descrip || undefined}>
          {r.val_class_descrip || '—'}
        </span>
      )
    case 'pro_type':
      return <span className="text-[11px] font-mono" style={{ color: 'var(--c-text-2)' }}>{r.pro_type || '—'}</span>
    case 'pro_type_descrip':
      return (
        <span className="text-xs block" style={{ color: 'var(--c-text-2)', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.pro_type_descrip || undefined}>
          {r.pro_type_descrip || '—'}
        </span>
      )
    case 'planta_raw':
      return (
        <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded"
          style={{ background: 'rgba(0,174,142,0.06)', color: 'var(--c-text-2)' }}>
          {r.planta_raw || '—'}
        </span>
      )
    case 'base_unit':
      return <span className="text-[11px]" style={{ color: 'var(--c-text-2)' }}>{r.base_unit || '—'}</span>
    case 'total_stock':
      return <span className="text-xs font-mono" style={{ color: 'var(--c-text-2)' }}>{fmtNum(r.total_stock)}</span>
    case 'fixed_cost_actual':
      return <span className="text-xs font-mono" style={{ color: 'var(--c-text-2)' }}>{fmt(r.fixed_cost_actual)}</span>
    case 'variable_cost_actual':
      return <span className="text-xs font-mono" style={{ color: 'var(--c-text-2)' }}>{fmt(r.variable_cost_actual)}</span>
    case 'full_cost_actual':
      return <span className="text-xs font-semibold" style={{ color: 'var(--c-text-1)' }}>{fmt(r.full_cost_actual)}</span>
    case 'fixed_cost_esperado':
      return <span className="text-xs font-mono" style={{ color: 'var(--c-text-2)' }}>{fmt(r.fixed_cost_esperado)}</span>
    case 'costo_variable_esperado':
      return (
        <span className="text-xs font-semibold"
          style={{ color: sube ? '#ef4444' : baja ? '#22c55e' : 'var(--c-text-1)' }}>
          {fmt(r.costo_variable_esperado)}
        </span>
      )
    case 'costo_total_esperado':
      return <span className="text-xs font-semibold" style={{ color: 'var(--c-text-1)' }}>{fmt(r.costo_total_esperado)}</span>
    case 'var_variable':
      return (
        <span className="text-xs font-mono" style={{ color: 'var(--c-text-2)' }}>
          {r.var_variable != null ? fmtPct(r.var_variable) : <TendenciaChip row={r} />}
        </span>
      )
  }
}

export default function TablaSimulacion() {
  const { usuario } = useAuthStore()
  const puedeSubirSim = usuario?.rol === 'administrador' || usuario?.rol === 'actualizador_simulacion'
  const { chips, text } = useSimulacionFilterStore()
  const { sortKey, sortDir, handleSort, clearSort } = useSortPrefs<SimSortKey>('simulacion_v2', null, 'asc')
  const { visible: visibleCols, toggle: toggleCol } = useColumnPrefs(usuario?.id)

  const [data,       setData]       = useState<SimResponse | null>(null)
  const [stats,      setStats]      = useState({ suben: 0, bajan: 0, iguales: 0, sinDatos: 0, total: 0 })
  const [loading,    setLoading]    = useState(true)
  const [periodoSel, setPeriodoSel] = useState(() => {
    try {
      return localStorage.getItem(PERIODO_STORAGE_KEY) || periodoActualSim()
    } catch {
      return periodoActualSim()
    }
  })
  const [periodoUpload, setPeriodoUpload] = useState(() => periodoActualSim())
  const [pagina,     setPagina]     = useState(1)
  const [view,       setView]       = useState<'tabla' | 'costos'>('tabla')
  const [showColPicker, setShowColPicker] = useState(false)
  const colPickerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (colPickerRef.current && !colPickerRef.current.contains(e.target as Node)) {
        setShowColPicker(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const buildFilterParams = useCallback((
    filterChips: { field: string; value: string }[],
    filterText: string,
  ) => {
    const params: Record<string, string | number> = {}
    const q = filterText.trim()
    if (q) params.busqueda = q
    const tendenciaChip = filterChips.find(c => c.field === 'tendencia')
    if (tendenciaChip) params.tendencia = tendenciaChip.value
    return params
  }, [])

  const cargarStats = useCallback(async (periodo: string) => {
    try {
      const res = await api.get('/simulacion/stats', { params: { periodo } })
      setStats({
        suben:    res.data.suben,
        bajan:    res.data.bajan,
        iguales:  res.data.iguales,
        sinDatos: res.data.sin_datos,
        total:    res.data.total,
      })
    } catch { /* silenciado */ }
  }, [])

  const cargar = useCallback(async (opts: {
    periodo?: string; page?: number
    chips?: { field: string; value: string }[]
    text?: string
    sortKey?: SimSortKey | null; sortDir?: 'asc' | 'desc'
  }) => {
    setLoading(true)
    try {
      const filterParams = buildFilterParams(opts.chips ?? chips, opts.text ?? text)
      const sk = opts.sortKey !== undefined ? opts.sortKey : sortKey
      const sd = opts.sortDir ?? sortDir
      const params: Record<string, string | number> = {
        page:  opts.page ?? 1,
        limit: PAGE_SIZE,
        ...filterParams,
      }
      if (opts.periodo) params.periodo = opts.periodo
      if (sk) { params.sort_by = sk; params.sort_dir = sd }

      const res = await api.get('/simulacion/', { params })
      setData(res.data)

      const periodos = (res.data.periodos as string[]) ?? []
      const periodo = res.data.periodo_activo as string | null
      if (periodo) {
        setPeriodoSel(periodo)
        savePeriodoSim(periodo)
        cargarStats(periodo)
      } else if (periodos.length === 0) {
        setPeriodoSel(periodoActualSim())
      }
    } catch { /* silenciado */ }
    finally { setLoading(false) }
  }, [cargarStats, chips, text, buildFilterParams, sortKey, sortDir])

  const initialLoadDone = useRef(false)
  useEffect(() => {
    if (initialLoadDone.current) return
    initialLoadDone.current = true
    const preferido = (() => {
      try {
        return localStorage.getItem(PERIODO_STORAGE_KEY) || periodoActualSim()
      } catch {
        return periodoActualSim()
      }
    })()
    cargar({ periodo: preferido, sortKey: null })
    // Carga inicial una sola vez al montar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const skipFilterEffect = useRef(true)
  useEffect(() => {
    if (skipFilterEffect.current) {
      skipFilterEffect.current = false
      return
    }
    const timer = setTimeout(() => {
      setPagina(1)
      cargar({ periodo: periodoSel, page: 1, chips, text, sortKey, sortDir })
    }, 400)
    return () => clearTimeout(timer)
    // periodoSel se lee al disparar; no debe re-cargar solo por sync del API
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chips, text, sortKey, sortDir])

  const handlePeriodo = (p: string) => {
    setPeriodoSel(p)
    savePeriodoSim(p)
    setPagina(1)
    useSimulacionFilterStore.getState().clearAll()
    cargar({ periodo: p, page: 1, chips: [], text: '' })
  }
  const handlePagina = (p: number) => {
    setPagina(p)
    cargar({ periodo: periodoSel, page: p, chips, text })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const rawRegistros = data?.registros ?? []

  const {
    colFilterPanel,
    renderFilterHeader,
    filterRows,
    colFiltersActivos,
    clearAllColFilters,
    clearColFilter,
    selectedValuesForCol,
    colFilterLabels,
  } = useColumnFilters<SimColId, Registro>({
    filterableCols: FILTERABLE_COLS,
    data: rawRegistros,
    getValues: getSimColValues,
    colLabels: SIM_COL_LABELS,
  })

  const registros = useMemo(() => filterRows(rawRegistros), [rawRegistros, filterRows, colFiltersActivos])
  const tendenciaActiva = chips.find(c => c.field === 'tendencia')?.value ?? null

  const filtrarPorCard = (tendencia: string | null) => {
    const { upsertChip, removeChip } = useSimulacionFilterStore.getState()
    if (tendencia == null) {
      removeChip('tendencia')
      return
    }
    if (tendenciaActiva === tendencia) {
      removeChip('tendencia')
      return
    }
    const meta = TENDENCIA_CARD[tendencia]
    if (!meta) return
    upsertChip({
      field: 'tendencia',
      label: 'Tendencia',
      value: meta.value,
      display: meta.display,
    })
  }
  const filtrosActivos = (text.trim() ? 1 : 0) + chips.length + colFiltersActivos
  const activeCols = COLS.filter(c => visibleCols.includes(c.id))
  const colCount = activeCols.length || 1
  const minWidth = Math.max(640, colCount * 110)

  const thStyle: React.CSSProperties = {
    fontFamily: 'Assistant, sans-serif', color: 'var(--c-text-3)',
    background: 'var(--c-surface-2)', borderBottom: '1px solid var(--c-border)',
    textAlign: 'left', padding: '8px 10px', fontSize: 10, fontWeight: 700,
    textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap',
  }

  const columnasPicker = (
    <div style={{ position: 'relative' }} ref={colPickerRef}>
      <button onClick={() => setShowColPicker(v => !v)}
        className="flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-semibold rounded-lg transition-all"
        style={{
          border: `1px solid ${showColPicker ? 'rgba(0,174,142,0.4)' : 'var(--c-border)'}`,
          color: showColPicker ? 'var(--c-accent)' : 'var(--c-text-2)',
          background: showColPicker ? 'rgba(0,174,142,0.06)' : 'transparent',
          cursor: 'pointer',
        }}>
        <Columns3 size={12} />
        Columnas
        {visibleCols.length < COLS.length && (
          <span className="flex items-center justify-center w-4 h-4 rounded-full text-[9px] font-bold text-white"
            style={{ background: 'var(--c-accent)' }}>
            {visibleCols.length}
          </span>
        )}
      </button>
      {showColPicker && (
        <div className="rounded-xl overflow-hidden"
          style={{
            position: 'absolute',
            top: '100%',
            right: 0,
            marginTop: 4,
            zIndex: 9999, minWidth: 220, maxHeight: 360, overflowY: 'auto',
            background: 'var(--c-surface)',
            border: '1px solid var(--c-border)',
            boxShadow: '0 8px 24px rgba(0,0,0,0.14)',
          }}>
          <div className="px-3 py-2" style={{ borderBottom: '1px solid var(--c-border)' }}>
            <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--c-text-3)' }}>
              Columnas visibles
            </p>
          </div>
          <div className="py-1">
            {COLS.map(col => {
              const on = visibleCols.includes(col.id)
              return (
                <button key={col.id} type="button"
                  onClick={() => toggleCol(col.id)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[12px] transition-colors"
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: on ? 'var(--c-text-1)' : 'var(--c-text-3)',
                  }}>
                  <span className="flex items-center justify-center w-4 h-4 rounded flex-shrink-0"
                    style={{
                      background: on ? 'var(--c-accent)' : 'transparent',
                      border: `1.5px solid ${on ? 'var(--c-accent)' : 'var(--c-border-2)'}`,
                    }}>
                    {on && (
                      <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                        <path d="M1.5 4L3.2 5.7L6.5 2.5" stroke="white" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    )}
                  </span>
                  {col.label}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )

  const pageToolbar = (
    <div className="relative flex items-center gap-3 px-5 py-2.5">
      <div className="flex-shrink-0 min-w-[120px] z-[1]">
        <p
          className="text-[15px] font-bold leading-tight"
          style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}
        >
          Simulación
        </p>
        <p className="text-[11px] mt-0.5 toolbar-title-sub" style={{ color: 'var(--c-text-3)' }}>
          {view === 'costos'
            ? 'Evolución de costos'
            : loading
              ? 'Cargando…'
              : `${data?.total ?? 0} registros${periodoSel ? ` · ${periodoSel}` : ''}`}
        </p>
      </div>

      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 hidden sm:block">
        <div className="flex rounded-lg overflow-hidden" style={{ border: '1px solid var(--c-border)' }}>
          {([
            { key: 'tabla',  icon: <List size={13} />,             label: 'Tabla' },
            { key: 'costos', icon: <CircleDollarSign size={13} />, label: 'Costos' },
          ] as const).map(tab => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setView(tab.key)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium transition-colors"
              style={{
                background: view === tab.key ? 'var(--c-accent)' : 'transparent',
                color: view === tab.key ? '#fff' : 'var(--c-text-3)',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              {tab.icon}{tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0 ml-auto z-[1]">
        {view === 'tabla' && sortKey && (
          <button onClick={() => { clearSort(); cargar({ periodo: periodoSel, page: 1, chips, text, sortKey: null }) }}
            className="flex items-center gap-1 text-[11px] transition-colors"
            style={{ color: 'var(--c-text-3)', background: 'none', border: 'none', cursor: 'pointer' }}
            onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-1)'}
            onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-3)'}>
            <X size={10} /> Quitar orden
          </button>
        )}

        <div className="flex rounded-lg overflow-hidden sm:hidden" style={{ border: '1px solid var(--c-border)' }}>
          {([
            { key: 'tabla',  icon: <List size={13} /> },
            { key: 'costos', icon: <CircleDollarSign size={13} /> },
          ] as const).map(tab => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setView(tab.key)}
              className="flex items-center justify-center px-2.5 py-1.5 transition-colors"
              style={{
                background: view === tab.key ? 'var(--c-accent)' : 'transparent',
                color: view === tab.key ? '#fff' : 'var(--c-text-3)',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              {tab.icon}
            </button>
          ))}
        </div>

        <div className="w-px h-5 mx-0.5" style={{ background: 'var(--c-border)' }} />
        <ThemeToggle />
      </div>
    </div>
  )

  const uploadControl = puedeSubirSim ? (
    <CompactFileUpload
      endpoint="/archivos/simulacion"
      inputId="upload-simulacion"
      accent="#00ae8e"
      label="Subir simulación"
      queryParams={{ periodo: periodoUpload }}
      onDone={() => cargar({ periodo: periodoUpload, page: 1 })}
      headerRight={(
        <div className="flex items-center gap-2">
          <span className="text-[11px]" style={{ color: 'var(--c-text-3)' }}>Periodo</span>
          <MonthPicker
            value={periodoUpload}
            onChange={setPeriodoUpload}
            style={{ padding: '4px 8px', fontSize: 11, borderRadius: 6 }}
          />
        </div>
      )}
    />
  ) : null

  if (view === 'costos') {
    return (
      <Layout hideNavbar toolbar={pageToolbar}>
        <TendenciasCostoView />
      </Layout>
    )
  }

  if (!loading && (!data || (stats.total === 0 && !filtrosActivos))) {
    const isEmpty = !data || (data.registros.length === 0 && !filtrosActivos)
    if (isEmpty) return (
      <Layout hideNavbar toolbar={pageToolbar}>
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center"
            style={{ background: 'rgba(0,174,142,0.06)', border: '1px solid var(--c-border)' }}>
            <BarChart2 size={22} style={{ color: 'var(--c-text-3)' }} />
          </div>
          <div className="text-center">
            <p className="text-sm font-semibold mb-1" style={{ color: 'var(--c-text-1)' }}>Sin datos de simulación</p>
            <p className="text-xs mb-3" style={{ color: 'var(--c-text-3)' }}>
              {puedeSubirSim ? 'Usa «Subir simulación» para cargar un archivo' : 'Aún no hay datos de simulación cargados'}
            </p>
            {uploadControl}
          </div>
        </div>
      </Layout>
    )
  }

  return (
    <Layout hideNavbar toolbar={pageToolbar}>
      {colFilterPanel}
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-5 gap-3 metrics-grid">
          <StatCard
            label="Total"
            value={stats.total}
            sub="materiales"
            color="var(--c-text-1)"
            icon={Package}
            active={tendenciaActiva == null}
            onClick={() => filtrarPorCard(null)}
          />
          <StatCard
            label="Subió"
            value={stats.suben}
            sub={stats.suben > 0 ? 'vs ant.' : undefined}
            color="#ef4444"
            icon={ArrowUp}
            active={tendenciaActiva === 'sube'}
            onClick={() => filtrarPorCard('sube')}
          />
          <StatCard
            label="Bajó"
            value={stats.bajan}
            sub={stats.bajan > 0 ? 'vs ant.' : undefined}
            color="#22c55e"
            icon={ArrowDown}
            active={tendenciaActiva === 'baja'}
            onClick={() => filtrarPorCard('baja')}
          />
          <StatCard
            label="Sin cambio"
            value={stats.iguales}
            color="var(--c-text-3)"
            icon={Equal}
            active={tendenciaActiva === 'igual'}
            onClick={() => filtrarPorCard('igual')}
          />
          <StatCard
            label="Sin datos"
            value={stats.sinDatos}
            sub="1er periodo"
            color="var(--c-text-3)"
            icon={Minus}
            active={tendenciaActiva === 'sin_datos'}
            onClick={() => filtrarPorCard('sin_datos')}
          />
        </div>

        <div className="rounded-xl overflow-hidden"
          style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}>

          <div className="px-3 py-2.5 flex flex-wrap items-center gap-2"
            style={{ borderBottom: '1px solid var(--c-border)' }}>
            <div className="flex-1 min-w-[180px]">
              <SimulacionSmartSearch />
            </div>
            <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
              {(data?.periodos ?? []).length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-[12px] hide-mobile" style={{ color: 'var(--c-text-3)' }}>Periodo</span>
                  <select
                    value={periodoSel}
                    onChange={e => handlePeriodo(e.target.value)}
                    style={{
                      background: 'var(--c-surface-2)',
                      border: '1px solid var(--c-border)',
                      color: 'var(--c-text-1)',
                      borderRadius: 8,
                      fontSize: 13,
                      padding: '6px 10px',
                      outline: 'none',
                      cursor: 'pointer',
                    }}
                  >
                    {(data?.periodos ?? []).map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
              )}
              {uploadControl}
              {columnasPicker}
            </div>
            <div className="w-full flex items-center justify-between px-0.5">
              <span className="text-xs" style={{ color: 'var(--c-text-3)' }}>
                {loading ? 'Cargando…' : `Pág. ${pagina} de ${data?.paginas ?? 1}`}
              </span>
              {data?.anterior_periodo && (
                <span className="text-[11px]" style={{ color: 'var(--c-text-3)' }}>
                  Comparando con <span style={{ color: 'var(--c-text-2)', fontWeight: 600 }}>{data.anterior_periodo}</span>
                </span>
              )}
            </div>
          </div>

          <ColumnFilterChips
            filterableCols={FILTERABLE_COLS}
            selectedValuesForCol={selectedValuesForCol}
            colFilterLabels={colFilterLabels}
            clearColFilter={clearColFilter}
            clearAllColFilters={clearAllColFilters}
          />

          <TableScroll>
            <table className="w-full text-sm" style={{ minWidth }}>
              <thead>
                <tr>
                  {activeCols.map(col => renderFilterHeader(col.id, col.label, {
                    thStyle: { ...thStyle, textAlign: col.align ?? 'left' },
                    align: col.align ?? 'left',
                    sortButton: (
                      <button type="button" onClick={() => handleSort(col.id)}
                        className="inline-flex items-center"
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: 0, font: 'inherit' }}>
                        {col.label} <SortIcon col={col.id} sortKey={sortKey} sortDir={sortDir} />
                      </button>
                    ),
                  }))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={colCount} className="px-4 py-12 text-center text-sm" style={{ color: 'var(--c-text-3)' }}>
                      Cargando…
                    </td>
                  </tr>
                ) : registros.length === 0 ? (
                  <tr>
                    <td colSpan={colCount} className="px-4 py-12 text-center" style={{ color: 'var(--c-text-3)' }}>
                      <p className="text-sm mb-2">Sin resultados</p>
                      {filtrosActivos > 0 && (
                        <button onClick={() => useSimulacionFilterStore.getState().clearAll()}
                          className="text-[12px] font-medium"
                          style={{ color: 'var(--c-accent)', background: 'none', border: 'none', cursor: 'pointer' }}>
                          Limpiar filtros
                        </button>
                      )}
                    </td>
                  </tr>
                ) : registros.map(r => {
                  const sube = r.tendencia === 'sube', baja = r.tendencia === 'baja'
                  return (
                    <tr key={r.id} style={{
                      borderBottom: '1px solid var(--c-row-border)',
                      background: 'var(--c-surface)',
                    }}>
                      {activeCols.map(col => (
                        <td
                          key={col.id}
                          className="px-2.5 py-2.5"
                          style={{ textAlign: col.align ?? 'left' }}
                        >
                          {cellValue(r, col.id, sube, baja)}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </TableScroll>

          {(data?.paginas ?? 1) > 1 && (
            <div className="px-4 py-3 flex items-center justify-between"
              style={{ borderTop: '1px solid var(--c-border)' }}>
              <span className="text-[12px]" style={{ color: 'var(--c-text-3)' }}>
                {((pagina - 1) * PAGE_SIZE) + 1}–{Math.min(pagina * PAGE_SIZE, data?.total ?? 0)} de {data?.total ?? 0}
              </span>
              <div className="flex items-center gap-1">
                <button onClick={() => handlePagina(pagina - 1)} disabled={pagina <= 1}
                  className="flex items-center justify-center w-8 h-8 rounded-lg transition-colors disabled:opacity-30"
                  style={{ border: '1px solid var(--c-border)', background: 'var(--c-surface)', cursor: pagina <= 1 ? 'not-allowed' : 'pointer', color: 'var(--c-text-2)' }}>
                  <ChevronLeft size={14} />
                </button>

                {Array.from({ length: data?.paginas ?? 1 }, (_, i) => i + 1)
                  .filter(p => p === 1 || p === (data?.paginas ?? 1) || Math.abs(p - pagina) <= 2)
                  .reduce<(number | '…')[]>((acc, p, i, arr) => {
                    if (i > 0 && p - (arr[i - 1] as number) > 1) acc.push('…')
                    acc.push(p)
                    return acc
                  }, [])
                  .map((p, i) =>
                    p === '…' ? (
                      <span key={`e${i}`} className="w-8 text-center text-[12px]" style={{ color: 'var(--c-text-3)' }}>…</span>
                    ) : (
                      <button key={p} onClick={() => handlePagina(p as number)}
                        className="w-8 h-8 rounded-lg text-[12px] font-semibold transition-colors"
                        style={{
                          background: pagina === p ? 'var(--c-accent)' : 'var(--c-surface)',
                          color: pagina === p ? '#fff' : 'var(--c-text-2)',
                          border: `1px solid ${pagina === p ? 'var(--c-accent)' : 'var(--c-border)'}`,
                          cursor: 'pointer',
                        }}>
                        {p}
                      </button>
                    )
                  )
                }

                <button onClick={() => handlePagina(pagina + 1)} disabled={pagina >= (data?.paginas ?? 1)}
                  className="flex items-center justify-center w-8 h-8 rounded-lg transition-colors disabled:opacity-30"
                  style={{ border: '1px solid var(--c-border)', background: 'var(--c-surface)', cursor: pagina >= (data?.paginas ?? 1) ? 'not-allowed' : 'pointer', color: 'var(--c-text-2)' }}>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Layout>
  )
}
