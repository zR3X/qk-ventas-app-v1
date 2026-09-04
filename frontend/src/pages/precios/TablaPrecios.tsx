import { useEffect, useState, useMemo, useRef, useCallback, useLayoutEffect, startTransition } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import Layout from '../../components/Layout'
import ThemeToggle from '../../components/ThemeToggle'
import ConfirmDialog from '../../components/ConfirmDialog'
import TableScroll from '../../components/TableScroll'
import TendenciasView from '../../components/TendenciasView'
import DashboardView from '../dashboard/Dashboard'
import { PreciosSmartSearch } from '../../components/Navbar'
import api from '../../services/api'
import { useAuthStore } from '../../stores/authStore'
import { usePreciosFilterStore } from '../../stores/preciosFilterStore'
import { useSortPrefs } from '../../hooks/useSortPrefs'
import { useFiltrosFavoritos } from '../../hooks/useFiltrosFavoritos'
import type { FiltroFavorito, PlantillaState } from '../../hooks/useFiltrosFavoritos'
import {
  Plus, TrendingUp, X, ChevronUp, ChevronDown, ChevronsUpDown, ArrowRight,
  Bookmark, BookmarkCheck, Trash2, BarChart2, List, Columns3, Pencil, RotateCcw, LayoutDashboard, Filter, Star, AlertTriangle,
} from 'lucide-react'

interface Registro {
  id: number | null
  fk_vendedor: number
  fk_cliente: number | null
  fk_material: number | null
  fk_punto_entrega?: number | null
  cliente: string; punto_entrega: string;   sold_to?: string | null
  material: string; material_codigo: string | null
  vendedor: string; moneda_base: string | null; precio_base: string | null
  precio_exworks_mxn: string | null; precio_exworks_usd: string | null
  precio_exworks_eur?: string | null; precio_exworks_yen?: string | null
  costo_variable: string | null; costo_flete?: string | null
  utilidad_actual: string | null; porcentaje_ganancia: string | null; ganancia_minima_pct: string | null
  status: string; periodo_inicio: string | null; periodo_fin: string | null
  ship_to?: string | null
  dist_ch?: string | null
  precio_actual_ysd?: string | null
  moneda_actual_ysd?: string | null
  precio_ref?: string | null
  moneda_ysd?: string | null
  personnel_no?: string | null
  name_of_emp?: string | null
  business_field?: string | null
  sbu?: string | null
  vendedor_ysd?: string | null
  tiene_combinacion?: boolean
  origen?: string
  puede_editar?: boolean
}

type SortKey = 'cliente' | 'material' | 'vendedor' | 'porcentaje_ganancia' | 'status' | 'periodo_inicio' | 'precio_ref' | 'ship_to'
type SortDir = 'asc' | 'desc'
type PrecioColId =
  | 'id' | 'material' | 'cliente' | 'ship_to' | 'vendedor' | 'personnel'
  | 'precio_ref' | 'base' | 'costo_var' | 'ganancia'
  | 'status' | 'periodo' | 'bf' | 'sbu' | 'dist_ch'

type ColFilterId = 'material' | 'cliente' | 'ship_to' | 'vendedor' | 'personnel' | 'status' | 'bf' | 'sbu' | 'dist_ch'

const FILTERABLE_COLS: ColFilterId[] = [
  'material', 'cliente', 'ship_to', 'vendedor', 'personnel', 'status', 'bf', 'sbu', 'dist_ch',
]

/** Altura fija de fila (medición real ~58px). Obligatoria para virtualizar sin desfase. */
const ROW_H = 58
const SELECT_COL_WIDTH = 40
const VIRT_OVERSCAN = 10
const VIRT_MIN_ROWS = 60

const COLS: { id: PrecioColId; label: string }[] = [
  { id: 'id',         label: '#' },
  { id: 'material',   label: 'Material' },
  { id: 'cliente',    label: 'Cliente' },
  { id: 'ship_to',    label: 'Ship To' },
  { id: 'vendedor',   label: 'Vendedor' },
  { id: 'personnel',  label: 'Personnel No.' },
  { id: 'precio_ref', label: 'Precio YSD549' },
  { id: 'base',       label: 'Precio base' },
  { id: 'costo_var',  label: 'Costo Var.' },
  { id: 'ganancia',   label: '% Gan.' },
  { id: 'status',     label: 'Estado' },
  { id: 'periodo',    label: 'Periodo' },
  { id: 'bf',         label: 'Business Field' },
  { id: 'sbu',        label: 'SBU' },
  { id: 'dist_ch',    label: 'Dist. CH' },
]

/** Anchos fijos (px): evitan que las columnas se compriman; activan scroll horizontal. */
const COL_WIDTH: Record<PrecioColId, number> = {
  id: 52,
  material: 200,
  cliente: 170,
  ship_to: 110,
  vendedor: 140,
  personnel: 140,
  precio_ref: 128,
  base: 120,
  costo_var: 100,
  ganancia: 88,
  status: 118,
  periodo: 120,
  bf: 130,
  sbu: 100,
  dist_ch: 90,
}

const CELL_PAD = 'px-2.5 py-2.5'

const ACTION_COLS_WIDTH = 56 + SELECT_COL_WIDTH

function getRegistroRowKey(r: Registro): string {
  if (r.id != null) return `ficha:${r.id}`
  return [
    'cruce',
    r.ship_to ?? '',
    r.material_codigo ?? '',
    r.fk_cliente ?? '',
    r.fk_material ?? '',
    r.personnel_no ?? '',
    r.sold_to ?? '',
  ].join('|')
}

function RowCheckbox({
  checked,
  indeterminate,
  onToggle,
  ariaLabel,
}: {
  checked: boolean
  indeterminate?: boolean
  onToggle: (shiftKey: boolean) => void
  ariaLabel: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  const shiftRef = useRef(false)
  const [optimistic, setOptimistic] = useState<boolean | null>(null)
  const shown = optimistic ?? checked

  useLayoutEffect(() => {
    setOptimistic(null)
  }, [checked])

  useLayoutEffect(() => {
    if (ref.current) ref.current.indeterminate = !!indeterminate
  }, [indeterminate])

  return (
    <input
      ref={ref}
      type="checkbox"
      checked={shown}
      aria-label={ariaLabel}
      className="precios-row-checkbox"
      onPointerDown={e => {
        e.stopPropagation()
        shiftRef.current = e.shiftKey
      }}
      onChange={e => {
        e.stopPropagation()
        setOptimistic(e.target.checked)
        onToggle(shiftRef.current)
      }}
      onClick={e => e.stopPropagation()}
    />
  )
}

function normalizeSearchText(value: string): string {
  return value
    .replace(/\u00a0/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function normalizeFilterToken(value: string): string {
  return normalizeSearchText(value)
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
  return Boolean(ka && kb && ka === kb)
}

function registroSearchHaystack(r: Registro): string {
  return [
    r.cliente,
    r.punto_entrega,
    r.material,
    r.material_codigo,
    r.vendedor,
    r.vendedor_ysd,
    r.ship_to,
    r.sold_to,
    r.personnel_no,
    r.name_of_emp,
    r.business_field,
    r.sbu,
    r.dist_ch,
  ]
    .filter((v): v is string => v != null && v !== '')
    .join(' ')
}

function registroMatchesSearch(r: Registro, query: string): boolean {
  const tokens = normalizeSearchText(query).split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return true
  const haystack = normalizeSearchText(registroSearchHaystack(r))
  return tokens.every(token => haystack.includes(token))
}

const DEFAULT_VISIBLE: PrecioColId[] = [
  'id', 'material', 'cliente', 'ship_to', 'vendedor', 'precio_ref',
  'costo_var', 'ganancia', 'status', 'periodo',
]

function useColumnPrefs(userId: number | undefined) {
  const key = userId ? `precios_cols_v2_${userId}` : null

  const [visible, setVisibleState] = useState<PrecioColId[]>(() => {
    if (!key) return DEFAULT_VISIBLE
    try {
      const saved = localStorage.getItem(key)
      if (saved) {
        const parsed = JSON.parse(saved) as PrecioColId[]
        const valid = parsed.filter(id => COLS.some(c => c.id === id))
        if (valid.length > 0) return valid
      }
    } catch { /* ignore */ }
    return DEFAULT_VISIBLE
  })

  const persist = (next: PrecioColId[]) => {
    if (key) localStorage.setItem(key, JSON.stringify(next))
  }

  const toggle = (id: PrecioColId) => {
    setVisibleState(prev => {
      const next = prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
      const result = next.length === 0 ? prev : next
      persist(result)
      return result
    })
  }

  const setVisible = (cols: string[]) => {
    const valid = cols.filter((id): id is PrecioColId => COLS.some(c => c.id === id))
    const result = valid.length > 0 ? valid : DEFAULT_VISIBLE
    persist(result)
    setVisibleState(result)
  }

  return { visible, toggle, setVisible }
}

const statusConfig: Record<string, { label: string; bg: string; color: string }> = {
  borrador:         { label: 'Borrador',  bg: 'var(--chip-borrador-bg)',  color: 'var(--chip-borrador-fg)'  },
  pendiente:        { label: 'Pendiente', bg: 'var(--chip-pendiente-bg)', color: 'var(--chip-pendiente-fg)' },
  aprobado:         { label: 'Aprobado',  bg: 'var(--chip-aprobado-bg)',  color: 'var(--chip-aprobado-fg)'  },
  publicado:        { label: 'Publicado', bg: 'var(--chip-publicado-bg)', color: 'var(--chip-publicado-fg)' },
  sin_combinacion:  { label: 'Sin ficha', bg: 'rgba(100,116,139,0.12)',  color: '#64748b' },
}

function getColFilterValues(r: Registro, col: ColFilterId): string[] {
  switch (col) {
    case 'material':
      return [r.material, r.material_codigo].filter((v): v is string => Boolean(v))
    case 'cliente':
      return [r.cliente, r.punto_entrega].filter((v): v is string => Boolean(v))
    case 'ship_to':
      return [r.ship_to, r.sold_to].filter((v): v is string => Boolean(v))
    case 'vendedor':
      return [r.vendedor, r.vendedor_ysd, r.name_of_emp].filter((v): v is string => Boolean(v))
    case 'personnel':
      return [r.personnel_no, r.name_of_emp].filter((v): v is string => Boolean(v))
    case 'status':
      return r.status ? [r.status] : []
    case 'bf':
      return r.business_field ? [r.business_field] : []
    case 'sbu':
      return r.sbu ? [r.sbu] : []
    case 'dist_ch':
      return r.dist_ch ? [r.dist_ch] : []
  }
}

function uniqueFilterValues(values: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const v of values) {
    const key = normalizeFilterToken(v)
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(v)
  }
  return out.sort((a, b) => a.localeCompare(b, 'es'))
}

function rowMatchesColFilter(r: Registro, col: ColFilterId, selected: string[]): boolean {
  if (selected.length === 0) return true
  const targets = new Set(selected.map(normalizeFilterToken).filter(Boolean))
  return getColFilterValues(r, col).some(value => targets.has(normalizeFilterToken(value)))
}

function rowMatchesColFilterText(r: Registro, col: ColFilterId, query: string): boolean {
  const tokens = normalizeSearchText(query).split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return true
  const haystack = normalizeSearchText(getColFilterValues(r, col).join(' '))
  return tokens.every(token => haystack.includes(token))
}

const CHIP_FILTER_COLS = new Set<string>(['cliente', 'vendedor', 'material', 'status'])

const COL_FILTER_LABELS: Record<ColFilterId, string> = {
  material: 'Material',
  cliente: 'Cliente',
  ship_to: 'Ship To',
  vendedor: 'Vendedor',
  personnel: 'Personnel No.',
  status: 'Estado',
  bf: 'Business Field',
  sbu: 'SBU',
  dist_ch: 'Dist. CH',
}

function colFilterLabel(col: ColFilterId, value: string): string {
  if (col === 'status') return statusConfig[value]?.label || value
  return value || '—'
}

function chipsToColFilters(chips: { field: string; value: string }[]): Partial<Record<ColFilterId, string[]>> {
  const out: Partial<Record<ColFilterId, string[]>> = {}
  for (const chip of chips) {
    if (!CHIP_FILTER_COLS.has(chip.field) || !chip.value) continue
    const col = chip.field as ColFilterId
    out[col] = [chip.value]
  }
  return out
}

function SortIcon({ col, sortKey, sortDir }: { col: SortKey; sortKey: SortKey | null; sortDir: SortDir }) {
  if (sortKey !== col) return <ChevronsUpDown size={11} className="ml-1 inline opacity-25" />
  return sortDir === 'asc'
    ? <ChevronUp size={11} className="ml-1 inline" style={{ color: 'var(--c-accent)' }} />
    : <ChevronDown size={11} className="ml-1 inline" style={{ color: 'var(--c-accent)' }} />
}

const currencyFlagCode: Record<string, string> = { MXN: 'mx', USD: 'us', EUR: 'eu', YEN: 'jp' }

const fmt = (val: string | null, moneda = 'MXN') => {
  if (!val) return '—'
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: moneda, minimumFractionDigits: 2 }).format(parseFloat(val))
}
const fmtBase = (val: string | null) => {
  if (!val) return '—'
  return new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(parseFloat(val))
}
const fmtPct = (val: string | null) => val ? `${parseFloat(val).toFixed(2)}%` : '—'

function CurrencyAmount({
  amount,
  currency,
  semibold = false,
}: {
  amount: string | null | undefined
  currency?: string | null
  semibold?: boolean
}) {
  const flag = currency && currencyFlagCode[currency]
  return (
    <div
      className="flex items-center justify-end gap-1.5 min-w-0 max-w-full overflow-hidden"
      title={amount ? `${currency || ''} ${fmtBase(amount)}`.trim() : undefined}
    >
      {flag ? (
        <span
          className={`fi fi-${flag} flex-shrink-0`}
          style={{ fontSize: 12, borderRadius: 2, lineHeight: 1, width: 16, height: 12 }}
          aria-hidden
          title={currency || undefined}
        />
      ) : null}
      <span
        className={`text-[12px] tabular-nums text-right truncate ${semibold ? 'font-semibold' : ''}`}
        style={{
          color: semibold ? 'var(--c-text-1)' : 'var(--c-text-2)',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {amount ? fmtBase(amount) : '—'}
      </span>
    </div>
  )
}

function getExpiryInfo(periodoFin: string | null): { color: string; label: string } | null {
  if (!periodoFin) return null
  const fin = new Date(periodoFin)
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const diffMs = fin.getTime() - hoy.getTime()
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24))
  if (diffDays < 0)  return { color: '#ef4444', label: `−${Math.abs(diffDays)}d` }
  if (diffDays <= 30) return { color: '#f59e0b', label: `${diffDays}d` }
  return              { color: '#64748b', label: `${diffDays}d` }
}

function formatPeriodo(periodo: string | null): string {
  if (!periodo) return '—'
  // Ya viene como "Ene 2026" o similar
  if (/^[A-Za-záéíóúÁÉÍÓÚ]{3}\s+\d{4}$/.test(periodo.trim())) return periodo.trim()
  // ISO date → mes corto + año
  const d = new Date(periodo)
  if (!Number.isNaN(d.getTime())) {
    const meses = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
    return `${meses[d.getMonth()]} ${d.getFullYear()}`
  }
  return periodo
}

export default function TablaPrecios() {
  const navigate    = useNavigate()
  const { usuario } = useAuthStore()
  const { chips, text: busqueda } = usePreciosFilterStore()

  const [registros, setRegistros] = useState<Registro[]>([])
  const [loading,   setLoading]   = useState(true)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const selectedKeysRef = useRef(new Set<string>())
  const [selectionRev, setSelectionRev] = useState(0)
  const bumpSelection = useCallback((sync = false) => {
    if (sync) setSelectionRev(v => v + 1)
    else startTransition(() => setSelectionRev(v => v + 1))
  }, [])
  const [tendenciasCtx, setTendenciasCtx] = useState<{
    registros: (Registro & { id: number; fk_cliente: number; fk_material: number })[]
    clienteIds: string[]
  } | null>(null)
  const lastSelectIndexRef = useRef<number | null>(null)
  const pendingRowClickRef = useRef<number | null>(null)
  const [cruceAviso, setCruceAviso] = useState<string | null>(null)
  const [colFilters, setColFilters] = useState<Partial<Record<ColFilterId, string[]>>>({})
  const [soloFicha, setSoloFicha] = useState(false)
  const [openColFilter, setOpenColFilter] = useState<ColFilterId | null>(null)
  const [colFilterPos, setColFilterPos] = useState<{ top: number; left: number } | null>(null)
  const [colFilterQuery, setColFilterQuery] = useState('')
  const colFilterMenuRef = useRef<HTMLDivElement>(null)
  const colFilterBtnRef = useRef<HTMLButtonElement | null>(null)
  const tablaContainerRef = useRef<HTMLDivElement>(null)
  const [virtRange, setVirtRange] = useState({ start: 0, end: 60 })
  const virtRangeRef = useRef(virtRange)
  virtRangeRef.current = virtRange
  const userTouchedFilters = useRef(false)
  const checkboxTouchedRef = useRef(false)
  const colFilterQueryRef = useRef('')
  const openColFilterRef = useRef<ColFilterId | null>(null)
  const colFilterOptionsRef = useRef<Partial<Record<ColFilterId, string[]>>>({})
  const [view, setView] = useState<'dashboard' | 'tabla' | 'tendencias'>(() => {
    try {
      const v = sessionStorage.getItem('qk_precios_vista')
      if (v === 'dashboard' || v === 'tabla' || v === 'tendencias') return v
      if (v === 'busqueda') return 'tabla'
    } catch { /* ignore */ }
    return 'dashboard'
  })

  useEffect(() => {
    try { sessionStorage.setItem('qk_precios_vista', view) } catch { /* ignore */ }
  }, [view])

  const [filtroVendedor, setFiltroVendedor] = useState<'mio' | 'todos'>(() => {
    try {
      const v = sessionStorage.getItem('qk_precios_filtro_vendedor')
      if (v === 'mio' || v === 'todos') return v
    } catch { /* ignore */ }
    return 'todos'
  })

  useEffect(() => {
    try { sessionStorage.setItem('qk_precios_filtro_vendedor', filtroVendedor) } catch { /* ignore */ }
  }, [filtroVendedor])

  const puedeFiltrarVendedor = ['vendedor', 'administrador'].includes(usuario?.rol || '')

  const registrosVista = useMemo(() => {
    if (!puedeFiltrarVendedor || filtroVendedor === 'todos') return registros
    const codigo = (usuario?.codigo_empleado || '').trim()
    return registros.filter(r => {
      if (usuario?.id != null && r.fk_vendedor === usuario.id) return true
      const esCruceSinFicha = r.id == null || r.tiene_combinacion === false
      if (esCruceSinFicha && codigo && codesMatch(r.personnel_no, codigo)) return true
      return false
    })
  }, [registros, filtroVendedor, puedeFiltrarVendedor, usuario?.id, usuario?.codigo_empleado])

  const registrosConFicha = useMemo(
    () => registrosVista.filter(
      (r): r is Registro & { id: number; fk_cliente: number; fk_material: number } =>
        r.id != null && r.fk_cliente != null && r.fk_material != null,
    ),
    [registrosVista],
  )

  const vendedorPuedeCrearDesdeCruce = (r: Registro) => {
    if (usuario?.rol !== 'vendedor') return true
    const codigo = (usuario.codigo_empleado || '').trim()
    if (!codigo) return false
    if (usuario.id != null && r.fk_vendedor === usuario.id) return true
    if (r.personnel_no && codesMatch(r.personnel_no, codigo)) return true
    return false
  }

  const abrirRegistro = (r: Registro) => {
    if (r.id != null) {
      navigate(`/precios/${r.id}`)
      return
    }
    if (!vendedorPuedeCrearDesdeCruce(r)) {
      setCruceAviso('Esta combinación pertenece a otro vendedor. Usa «Mis registros» o elige una fila de tu alcance YSD.')
      return
    }
    setCruceAviso(null)
    const params = new URLSearchParams()
    if (r.ship_to) params.set('ship_to', r.ship_to)
    if (r.sold_to) params.set('sold_to', r.sold_to)
    if (r.material_codigo) params.set('material', r.material_codigo)
    if (r.fk_cliente != null) params.set('cliente_id', String(r.fk_cliente))
    if (r.fk_punto_entrega != null) params.set('punto_id', String(r.fk_punto_entrega))
    if (r.fk_material != null) params.set('material_id', String(r.fk_material))
    if (r.cliente) params.set('cliente_nombre', r.cliente)
    if (r.punto_entrega) params.set('punto_nombre', r.punto_entrega)
    if (r.material) params.set('material_nombre', r.material)
    if (r.precio_ref) params.set('precio_ref', r.precio_ref)
    if (r.moneda_ysd || r.moneda_base) params.set('moneda', r.moneda_ysd || r.moneda_base || '')
    navigate(`/precios/nuevo?${params.toString()}`)
  }

  const { sortKey, sortDir, handleSort, clearSort, setSort } = useSortPrefs<SortKey>('precios')
  const { visible: visibleCols, toggle: toggleCol, setVisible: setVisibleCols } = useColumnPrefs(usuario?.id)

  const { favoritos, guardar: guardarPlantilla, actualizar: actualizarPlantilla, eliminar: eliminarPlantilla, marcarComoDefault } = useFiltrosFavoritos()
  const [panelFavs, setPanelFavs]   = useState(false)
  const [nombreNuevo, setNombreNuevo] = useState('')
  const [editandoId, setEditandoId] = useState<number | null>(null)
  const [plantillaActivaId, setPlantillaActivaId] = useState<number | null>(null)
  const [guardando, setGuardando]   = useState(false)
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string
    message: string
    onConfirm: () => void
  } | null>(null)
  const [showColPicker, setShowColPicker] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  const colPickerRef = useRef<HTMLDivElement>(null)
  const colMenuRef = useRef<HTMLDivElement>(null)
  const plantillasMenuRef = useRef<HTMLDivElement>(null)
  const plantillaRestored = useRef(false)
  colFilterQueryRef.current = colFilterQuery
  openColFilterRef.current = openColFilter
  const [colMenuPos, setColMenuPos] = useState<{ top: number; right: number } | null>(null)
  const [plantillasMenuPos, setPlantillasMenuPos] = useState<{ top: number; right: number } | null>(null)

  const plantillaActivaKey = usuario?.id != null
    ? `qk_precios_plantilla_activa_${usuario.id}`
    : null

  useEffect(() => {
    if (!plantillaActivaKey || !plantillaRestored.current) return
    try {
      if (plantillaActivaId == null) localStorage.removeItem(plantillaActivaKey)
      else localStorage.setItem(plantillaActivaKey, String(plantillaActivaId))
    } catch { /* ignore */ }
  }, [plantillaActivaId, plantillaActivaKey])

  useEffect(() => {
    if (!panelFavs) return
    const handler = (e: MouseEvent) => {
      const t = e.target as Node
      if (panelRef.current?.contains(t) || plantillasMenuRef.current?.contains(t)) return
      setPanelFavs(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [panelFavs])

  useEffect(() => {
    if (!showColPicker) return
    const handler = (e: MouseEvent) => {
      const t = e.target as Node
      if (colPickerRef.current?.contains(t) || colMenuRef.current?.contains(t)) return
      setShowColPicker(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showColPicker])

  useEffect(() => {
    if (!showColPicker || !colPickerRef.current) {
      setColMenuPos(null)
      return
    }
    const update = () => {
      const rect = colPickerRef.current!.getBoundingClientRect()
      setColMenuPos({ top: rect.bottom + 4, right: window.innerWidth - rect.right })
    }
    update()
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [showColPicker])

  useEffect(() => {
    if (!panelFavs || !panelRef.current) {
      setPlantillasMenuPos(null)
      return
    }
    const update = () => {
      const rect = panelRef.current!.getBoundingClientRect()
      setPlantillasMenuPos({ top: rect.bottom + 6, right: window.innerWidth - rect.right })
    }
    update()
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [panelFavs])

  useEffect(() => {
    if (!openColFilter) return
    const handler = (e: PointerEvent) => {
      const t = e.target as Node
      if (colFilterMenuRef.current?.contains(t) || colFilterBtnRef.current?.contains(t)) return
      closeColFilterMenu()
    }
    document.addEventListener('pointerdown', handler)
    return () => document.removeEventListener('pointerdown', handler)
  }, [openColFilter])

  useEffect(() => {
    setVirtRange({ start: 0, end: 60 })
    const body = tablaContainerRef.current?.querySelector('.table-scroll-body') as HTMLElement | null
    body?.scrollTo({ top: 0 })
  }, [colFilters, colFilterQuery, openColFilter, chips, busqueda, soloFicha])

  useEffect(() => {
    if (!openColFilter || !colFilterBtnRef.current) {
      setColFilterPos(null)
      return
    }
    const update = () => {
      const rect = colFilterBtnRef.current!.getBoundingClientRect()
      setColFilterPos({
        top: rect.bottom + 4,
        left: Math.min(rect.left, window.innerWidth - 300),
      })
    }
    update()
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [openColFilter])

  const colFilterOptions = useMemo(() => {
    const opts: Partial<Record<ColFilterId, string[]>> = {}
    for (const col of FILTERABLE_COLS) {
      opts[col] = uniqueFilterValues(registrosVista.flatMap(r => getColFilterValues(r, col)))
    }
    return opts
  }, [registrosVista])
  colFilterOptionsRef.current = colFilterOptions

  const matchingColOptions = (col: ColFilterId, query: string) => {
    const q = normalizeSearchText(query)
    const all = colFilterOptionsRef.current[col] ?? []
    if (!q) return all
    return all.filter(v => normalizeSearchText(colFilterLabel(col, v)).includes(q)
      || normalizeSearchText(v).includes(q))
  }

  const commitQueryIfNeeded = (col: ColFilterId | null, query: string) => {
    if (!col) return
    const q = query.trim()
    if (!q) return
    const matches = matchingColOptions(col, q)
    if (matches.length === 0) return
    userTouchedFilters.current = true
    setColFilters(prev => ({ ...prev, [col]: matches }))
  }

  const closeColFilterMenu = () => {
    if (!checkboxTouchedRef.current) {
      commitQueryIfNeeded(openColFilterRef.current, colFilterQueryRef.current)
    }
    setOpenColFilter(null)
    setColFilterQuery('')
  }

  const openColFilterMenu = (col: ColFilterId, btn: HTMLButtonElement) => {
    if (openColFilter === col) {
      closeColFilterMenu()
      return
    }
    if (!checkboxTouchedRef.current) {
      commitQueryIfNeeded(openColFilter, colFilterQuery)
    }
    checkboxTouchedRef.current = false
    colFilterBtnRef.current = btn
    const rect = btn.getBoundingClientRect()
    setColFilterPos({ top: rect.bottom + 4, left: Math.min(rect.left, window.innerWidth - 300) })
    setOpenColFilter(col)
    setColFilterQuery('')
  }

  const toggleColFilterValue = (col: ColFilterId, value: string) => {
    userTouchedFilters.current = true
    checkboxTouchedRef.current = true
    const valueKey = normalizeFilterToken(value)
    setColFilters(prev => {
      const current = prev[col] ?? []
      const exists = current.some(v => normalizeFilterToken(v) === valueKey)
      const next = exists
        ? current.filter(v => normalizeFilterToken(v) !== valueKey)
        : [...current, value]
      const updated = { ...prev }
      if (next.length === 0) delete updated[col]
      else updated[col] = next
      return updated
    })
  }

  const selectMatchingColValues = (col: ColFilterId) => {
    const matches = matchingColOptions(col, colFilterQuery)
    if (matches.length === 0) return
    userTouchedFilters.current = true
    checkboxTouchedRef.current = true
    setColFilters(prev => ({ ...prev, [col]: matches }))
    setColFilterQuery('')
  }

  const clearColFilter = (col: ColFilterId) => {
    userTouchedFilters.current = true
    setColFilters(prev => {
      const next = { ...prev }
      delete next[col]
      return next
    })
    if (openColFilter === col) setColFilterQuery('')
  }

  const clearAllColFilters = () => {
    userTouchedFilters.current = true
    setColFilters({})
    setSoloFicha(false)
    setOpenColFilter(null)
    setColFilterQuery('')
  }

  const abrirTablaDesdeDashboard = (filter?: { status?: string | null; soloFicha?: boolean }) => {
    userTouchedFilters.current = true
    usePreciosFilterStore.getState().clearAll()
    setOpenColFilter(null)
    setColFilterQuery('')
    if (filter?.status) {
      setColFilters({ status: [filter.status] })
    } else {
      setColFilters({})
    }
    setSoloFicha(filter?.soloFicha === true || Boolean(filter?.status))
    setView('tabla')
  }

  const selectedValuesForCol = (col: ColFilterId): string[] => {
    if ((colFilters[col]?.length ?? 0) > 0) return colFilters[col] ?? []
    if (CHIP_FILTER_COLS.has(col)) {
      const chip = chips.find(c => c.field === col)
      if (chip?.value) return [chip.value]
    }
    return []
  }

  const colColumnFilterActive = (col: ColFilterId) => selectedValuesForCol(col).length > 0
    || (openColFilter === col && Boolean(colFilterQuery.trim()))

  const colFiltersActivos = FILTERABLE_COLS.filter(col => selectedValuesForCol(col).length > 0).length

  const estadoActual = (): PlantillaState => ({
    chips: [],
    text: busqueda,
    colFilters: Object.fromEntries(
      Object.entries(colFilters).filter(([, vals]) => (vals?.length ?? 0) > 0),
    ),
    columns: visibleCols,
    sortKey,
    sortDir,
    view,
    filtroVendedor,
  })

  const cancelarEdicion = () => {
    setEditandoId(null)
    setNombreNuevo('')
  }

  const handleGuardarPlantilla = async () => {
    if (!nombreNuevo.trim()) return
    setGuardando(true)
    try {
      if (editandoId != null) {
        await actualizarPlantilla(editandoId, nombreNuevo.trim(), estadoActual())
        cancelarEdicion()
      } else {
        await guardarPlantilla(nombreNuevo.trim(), estadoActual())
        setNombreNuevo('')
      }
    } finally { setGuardando(false) }
  }

  const iniciarEdicion = (fav: FiltroFavorito) => {
    setEditandoId(fav.id)
    setNombreNuevo(fav.nombre)
  }

  const aplicarPlantilla = (fav: FiltroFavorito) => {
    const store = usePreciosFilterStore.getState()
    store.clearAll()
    store.setText(fav.text)
    const fromCols = fav.colFilters && Object.keys(fav.colFilters).length > 0
      ? Object.fromEntries(
          Object.entries(fav.colFilters).filter(
            ([key, vals]) => FILTERABLE_COLS.includes(key as ColFilterId) && (vals?.length ?? 0) > 0,
          ),
        ) as Partial<Record<ColFilterId, string[]>>
      : chipsToColFilters(fav.chips)
    const dateChips = fav.chips.filter(c => c.field === 'fechaDesde' || c.field === 'fechaHasta')
    dateChips.forEach(c => store.upsertChip(c))
    if (fav.columns) setVisibleCols(fav.columns)
    if (fav.sortKey) setSort(fav.sortKey as SortKey, fav.sortDir ?? 'asc')
    else clearSort()
    if (fav.view === 'tendencias' || fav.view === 'dashboard' || fav.view === 'tabla') {
      setView(fav.view)
    } else {
      setView('tabla')
    }
    setFiltroVendedor(fav.filtroVendedor === 'mio' ? 'mio' : 'todos')
    setColFilters(fromCols)
    setSoloFicha(false)
    setOpenColFilter(null)
    setColFilterQuery('')
    setPlantillaActivaId(fav.id)
    plantillaRestored.current = true
    cancelarEdicion()
  }

  useEffect(() => {
    if (plantillaRestored.current || favoritos.length === 0 || !plantillaActivaKey) return
    if (userTouchedFilters.current) {
      plantillaRestored.current = true
      return
    }
    let storedId: number | null = null
    try {
      const raw = localStorage.getItem(plantillaActivaKey)
      const n = Number(raw)
      if (Number.isFinite(n) && n > 0) storedId = n
    } catch { /* ignore */ }
    const stored = storedId != null ? favoritos.find(f => f.id === storedId) : null
    const def = favoritos.find(f => f.es_default)
    const toApply = stored ?? def
    plantillaRestored.current = true
    if (!toApply) {
      setPlantillaActivaId(null)
      return
    }
    aplicarPlantilla(toApply)
  }, [favoritos, plantillaActivaKey])

  const limpiarVista = () => {
    usePreciosFilterStore.getState().clearAll()
    setColFilters({})
    setSoloFicha(false)
    setOpenColFilter(null)
    setColFilterQuery('')
    setFiltroVendedor('todos')
    setVisibleCols(DEFAULT_VISIBLE)
    clearSort()
    setPlantillaActivaId(null)
    cancelarEdicion()
  }

  const handleMarcarDefault = async (fav: FiltroFavorito) => {
    if (fav.es_default) {
      await marcarComoDefault(fav.id, false)
      return
    }
    await marcarComoDefault(fav.id, true)
    if (plantillaActivaId === fav.id) {
      aplicarPlantilla({ ...fav, es_default: true })
    }
  }

  const confirmarEliminarPlantilla = (fav: FiltroFavorito) => {
    setConfirmDialog({
      title: 'Eliminar plantilla',
      message: `¿Eliminar la plantilla «${fav.nombre}»? Esta acción no se puede deshacer.`,
      onConfirm: async () => {
        setConfirmDialog(null)
        if (editandoId === fav.id) cancelarEdicion()
        if (plantillaActivaId === fav.id) limpiarVista()
        await eliminarPlantilla(fav.id)
      },
    })
  }

  const eliminarTodasPlantillas = () => {
    if (favoritos.length === 0) return
    setConfirmDialog({
      title: 'Eliminar todas las plantillas',
      message: `¿Eliminar las ${favoritos.length} plantillas guardadas? Esta acción no se puede deshacer.`,
      onConfirm: async () => {
        setConfirmDialog(null)
        await Promise.all(favoritos.map(f => eliminarPlantilla(f.id)))
        setPlantillaActivaId(null)
        cancelarEdicion()
      },
    })
  }

  const resumenPlantilla = (fav: FiltroFavorito) => {
    const parts: string[] = []
    if (fav.text) parts.push(`"${fav.text}"`)
    const colEntries = Object.entries(fav.colFilters ?? {}).filter(([, vals]) => (vals?.length ?? 0) > 0)
    if (colEntries.length > 0) {
      for (const [col, vals] of colEntries) {
        const label = COL_FILTER_LABELS[col as ColFilterId] || col
        const display = vals!.length === 1
          ? colFilterLabel(col as ColFilterId, vals![0])
          : `${vals!.length} valores`
        parts.push(`${label}: ${display}`)
      }
    } else if (fav.chips.length) {
      parts.push(...fav.chips.map(c => `${c.label}: ${c.display}`))
    }
    if (fav.columns && fav.columns.length < COLS.length) {
      parts.push(`${fav.columns.length}/${COLS.length} cols`)
    }
    if (fav.sortKey) parts.push(`Orden: ${fav.sortKey}`)
    if (fav.view === 'dashboard') parts.push('Dashboard')
    if (fav.view === 'tendencias') parts.push('Tendencias')
    if (fav.view === 'tabla') parts.push('Tabla')
    if (fav.es_default) parts.push('Predeterminada')
    if (fav.filtroVendedor === 'mio') parts.push('Mis registros')
    return parts.length ? parts.join(' · ') : 'Vista por defecto'
  }

  const colVisible = (id: PrecioColId) => visibleCols.includes(id)
  const colCount = visibleCols.length + 3
  const tableMinWidth = useMemo(
    () => visibleCols.reduce((sum, id) => sum + COL_WIDTH[id], ACTION_COLS_WIDTH),
    [visibleCols],
  )

  useEffect(() => {
    let cancelled = false
    const cacheKey = usuario?.id ? `qk_precios_detalle_${usuario.id}` : 'qk_precios_detalle'
    try {
      const raw = sessionStorage.getItem(cacheKey)
      if (raw) {
        const parsed = JSON.parse(raw) as { ts?: number; data?: Registro[] }
        if (
          parsed.ts
          && Date.now() - parsed.ts < 120000
          && Array.isArray(parsed.data)
          && parsed.data.length > 0
        ) {
          setRegistros(parsed.data)
          setLoading(false)
        }
      }
    } catch { /* ignore */ }

    api.get('/tabla-general/detalle')
      .then(res => {
        if (cancelled) return
        const data: Registro[] = res.data
        setRegistros(data)
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data }))
        } catch { /* ignore */ }
      })
      .catch(err => console.error(err))
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [usuario?.id])

  const filtrados = useMemo(() => {
    let data = registrosVista

    if (soloFicha) {
      data = data.filter(r => r.id != null && r.fk_cliente != null && r.fk_material != null)
    }

    if (busqueda.trim()) {
      data = data.filter(r => registroMatchesSearch(r, busqueda))
    }

    for (const chip of chips) {
      if (CHIP_FILTER_COLS.has(chip.field) && (colFilters[chip.field as ColFilterId]?.length ?? 0) > 0) {
        continue
      }
      switch (chip.field) {
        case 'cliente': {
          const target = normalizeSearchText(chip.value)
          data = data.filter(r =>
            normalizeSearchText(r.cliente).includes(target) ||
            normalizeSearchText(r.punto_entrega || '').includes(target),
          )
          break
        }
        case 'vendedor': {
          const target = normalizeFilterToken(chip.value)
          data = data.filter(r => getColFilterValues(r, 'vendedor').some(v => normalizeFilterToken(v) === target))
          break
        }
        case 'material': {
          const target = normalizeSearchText(chip.value)
          data = data.filter(r =>
            normalizeSearchText(r.material).includes(target) ||
            normalizeSearchText(r.material_codigo || '').includes(target),
          )
          break
        }
        case 'status':     data = data.filter(r => r.status   === chip.value); break
        case 'fechaDesde': data = data.filter(r => r.periodo_inicio != null && r.periodo_inicio >= chip.value); break
        case 'fechaHasta': data = data.filter(r => r.periodo_inicio != null && r.periodo_inicio <= chip.value); break
      }
    }

    for (const col of FILTERABLE_COLS) {
      if (openColFilter === col && colFilterQuery.trim()) {
        data = data.filter(r => rowMatchesColFilterText(r, col, colFilterQuery))
        continue
      }
      const selected = selectedValuesForCol(col)
      if (selected.length > 0) {
        data = data.filter(r => rowMatchesColFilter(r, col, selected))
      }
    }

    if (sortKey) {
      data = [...data].sort((a, b) => {
        if (sortKey === 'porcentaje_ganancia' || sortKey === 'precio_ref') {
          const va = parseFloat((a[sortKey] as string | null) || '0')
          const vb = parseFloat((b[sortKey] as string | null) || '0')
          return sortDir === 'asc' ? va - vb : vb - va
        }
        return sortDir === 'asc'
          ? String(a[sortKey] || '').localeCompare(String(b[sortKey] || ''))
          : String(b[sortKey] || '').localeCompare(String(a[sortKey] || ''))
      })
    }
    return data
  }, [registrosVista, soloFicha, busqueda, chips, colFilters, colFilterQuery, openColFilter, sortKey, sortDir])

  const filtrosActivos = chips.length + (busqueda ? 1 : 0) + colFiltersActivos + (soloFicha ? 1 : 0)

  const visibleRowKeys = useMemo(() => filtrados.map(getRegistroRowKey), [filtrados])
  const filtradosRef = useRef(filtrados)
  filtradosRef.current = filtrados

  const selectedVisibleCount = useMemo(() => {
    void selectionRev
    const keys = selectedKeysRef.current
    return visibleRowKeys.filter(k => keys.has(k)).length
  }, [visibleRowKeys, selectionRev])
  const allVisibleSelected = filtrados.length > 0 && selectedVisibleCount === filtrados.length
  const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected
  const selectedCount = useMemo(() => {
    void selectionRev
    return selectedKeysRef.current.size
  }, [selectionRev])

  const toggleRowSelection = useCallback((r: Registro, index: number, shiftKey: boolean) => {
    const key = getRegistroRowKey(r)
    const keys = selectedKeysRef.current
    if (shiftKey && lastSelectIndexRef.current != null) {
      const rows = filtradosRef.current
      const start = Math.min(lastSelectIndexRef.current, index)
      const end = Math.max(lastSelectIndexRef.current, index)
      for (let i = start; i <= end; i++) {
        keys.add(getRegistroRowKey(rows[i]))
      }
    } else if (keys.has(key)) {
      keys.delete(key)
    } else {
      keys.add(key)
    }
    lastSelectIndexRef.current = index
    bumpSelection()
  }, [bumpSelection])

  const handleRowClick = useCallback((r: Registro, index: number, e: React.MouseEvent) => {
    if (pendingRowClickRef.current != null) {
      clearTimeout(pendingRowClickRef.current)
    }
    pendingRowClickRef.current = window.setTimeout(() => {
      pendingRowClickRef.current = null
      toggleRowSelection(r, index, e.shiftKey)
    }, 220)
  }, [toggleRowSelection])

  const handleRowDoubleClick = useCallback((r: Registro) => {
    if (pendingRowClickRef.current != null) {
      clearTimeout(pendingRowClickRef.current)
      pendingRowClickRef.current = null
    }
    abrirRegistro(r)
  }, [abrirRegistro])

  const toggleAllVisible = useCallback(() => {
    const keys = selectedKeysRef.current
    if (allVisibleSelected) {
      visibleRowKeys.forEach(k => keys.delete(k))
    } else {
      visibleRowKeys.forEach(k => keys.add(k))
    }
    bumpSelection(true)
  }, [allVisibleSelected, visibleRowKeys, bumpSelection])

  const clearSelection = useCallback(() => {
    selectedKeysRef.current.clear()
    bumpSelection(true)
  }, [bumpSelection])

  const verTendenciasSeleccion = () => {
    const keys = selectedKeysRef.current
    const selected = filtrados.filter(r => keys.has(getRegistroRowKey(r)))
    const conFicha = selected.filter(
      (r): r is Registro & { id: number; fk_cliente: number; fk_material: number } =>
        r.id != null && r.fk_cliente != null && r.fk_material != null,
    )
    if (conFicha.length === 0) {
      setCruceAviso('Selecciona al menos una combinación con ficha de precio para ver tendencias.')
      return
    }
    setCruceAviso(null)
    const clienteIds = [...new Set(conFicha.map(r => String(r.fk_cliente)))].slice(0, 6)
    setTendenciasCtx({ registros: conFicha, clienteIds })
    setView('tendencias')
  }

  const cambiarVista = (v: 'dashboard' | 'tabla' | 'tendencias') => {
    if (v === 'tendencias') setTendenciasCtx(null)
    setView(v)
  }

  const virtualize = view === 'tabla' && filtrados.length > VIRT_MIN_ROWS
  const virtStart = virtualize ? virtRange.start : 0
  const virtEnd = virtualize ? Math.min(filtrados.length, virtRange.end) : filtrados.length
  const visibleRows = virtualize ? filtrados.slice(virtStart, virtEnd) : filtrados

  useEffect(() => {
    if (!virtualize) return
    const body = tablaContainerRef.current?.querySelector('.table-scroll-body') as HTMLElement | null
    if (!body) return

    const update = () => {
      const n = filtrados.length
      if (n === 0) return
      const start = Math.max(0, Math.floor(body.scrollTop / ROW_H) - VIRT_OVERSCAN)
      const visible = Math.ceil(body.clientHeight / ROW_H) + VIRT_OVERSCAN * 2
      const end = Math.min(n, start + Math.max(visible, 1))
      const prev = virtRangeRef.current
      if (prev.start === start && prev.end === end) return
      setVirtRange({ start, end })
    }

    let raf = 0
    const onScroll = () => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        update()
      })
    }

    update()
    body.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      body.removeEventListener('scroll', onScroll)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [filtrados.length, virtualize])

  const thStyle: React.CSSProperties = {
    fontFamily: 'Assistant, sans-serif', color: 'var(--c-text-3)',
    background: 'var(--c-surface-2)', borderBottom: '1px solid var(--c-border)',
    textAlign: 'left', padding: '10px 10px', fontSize: 11,
    fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', whiteSpace: 'nowrap',
    position: 'sticky', top: 0, zIndex: 5,
    overflow: 'hidden',
    boxSizing: 'border-box',
  }

  const tdStyle: React.CSSProperties = {
    overflow: 'hidden',
    verticalAlign: 'middle',
    boxSizing: 'border-box',
    maxWidth: 0,
  }

  const renderFilterHeader = (
    col: ColFilterId,
    label: string,
    sortCol?: SortKey,
    align: 'left' | 'right' = 'left',
  ) => {
    const isFiltered = colColumnFilterActive(col)
    const filterCount = selectedValuesForCol(col).length
    return (
      <th style={{ ...thStyle, textAlign: align }}>
        <div className={`flex items-center gap-1 ${align === 'right' ? 'justify-end' : ''}`}>
          {sortCol ? (
            <button
              type="button"
              onClick={() => handleSort(sortCol)}
              className="inline-flex items-center gap-0.5"
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: 0, font: 'inherit' }}
            >
              {label} <SortIcon col={sortCol} sortKey={sortKey} sortDir={sortDir} />
            </button>
          ) : (
            <span>{label}</span>
          )}
          <button
            type="button"
            title={isFiltered ? `Filtro activo (${filterCount})` : 'Filtrar columna'}
            onClick={e => { e.stopPropagation(); openColFilterMenu(col, e.currentTarget) }}
            className="inline-flex items-center justify-center w-5 h-5 rounded"
            style={{
              background: isFiltered ? 'rgba(0,174,142,0.12)' : 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: isFiltered ? 'var(--c-accent)' : 'var(--c-text-3)',
              flexShrink: 0,
            }}
          >
            <Filter size={11} fill={isFiltered ? 'currentColor' : 'none'} />
          </button>
        </div>
      </th>
    )
  }

  const colFilterPanel = openColFilter && colFilterPos && createPortal(
    <div
      ref={colFilterMenuRef}
      className="rounded-xl"
      onPointerDown={e => e.stopPropagation()}
      style={{
        position: 'fixed',
        top: colFilterPos.top,
        left: colFilterPos.left,
        zIndex: 10050,
        width: 280,
        maxHeight: 380,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--c-surface)',
        border: '1px solid var(--c-border)',
        boxShadow: '0 8px 24px rgba(0,0,0,0.14)',
      }}
    >
      <div className="px-3 py-2 flex items-center justify-between gap-2" style={{ borderBottom: '1px solid var(--c-border)' }}>
        <p className="text-[10px] font-bold uppercase tracking-widest truncate" style={{ color: 'var(--c-text-3)' }}>
          Filtrar: {COLS.find(c => c.id === openColFilter)?.label || openColFilter}
        </p>
        {selectedValuesForCol(openColFilter).length > 0 ? (
          <button
            type="button"
            onClick={() => clearColFilter(openColFilter)}
            className="text-[10px] font-semibold flex-shrink-0"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-accent)' }}
          >
            Limpiar
          </button>
        ) : null}
      </div>
      <div className="px-3 py-2 flex flex-col gap-1.5" style={{ borderBottom: '1px solid var(--c-border)' }}>
        <input
          type="text"
          value={colFilterQuery}
          onChange={e => setColFilterQuery(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault()
              selectMatchingColValues(openColFilter)
            }
          }}
          placeholder="Escribe para filtrar…"
          className="w-full text-[12px] px-2 py-1.5 rounded-md"
          style={{
            border: '1px solid var(--c-border)',
            background: 'var(--c-surface-2)',
            color: 'var(--c-text-1)',
            outline: 'none',
          }}
        />
        {colFilterQuery.trim() && (
          <button
            type="button"
            onClick={() => selectMatchingColValues(openColFilter)}
            className="text-[10px] font-semibold text-left"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-accent)', padding: 0 }}
          >
            Aplicar {matchingColOptions(openColFilter, colFilterQuery).length} coincidencias
          </button>
        )}
      </div>
      <div className="py-1 overflow-y-auto flex-1">
        {matchingColOptions(openColFilter, colFilterQuery).map(value => {
          const selected = selectedValuesForCol(openColFilter).some(
            v => normalizeFilterToken(v) === normalizeFilterToken(value),
          )
          return (
            <button
              key={normalizeFilterToken(value) || value}
              type="button"
              onClick={() => toggleColFilterValue(openColFilter, value)}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[12px]"
              style={{
                background: selected ? 'rgba(0,174,142,0.06)' : 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--c-text-1)',
              }}
            >
              <span
                className="flex items-center justify-center w-4 h-4 rounded flex-shrink-0"
                style={{
                  background: selected ? 'var(--c-accent)' : 'transparent',
                  border: `1.5px solid ${selected ? 'var(--c-accent)' : 'var(--c-border-2)'}`,
                }}
              >
                {selected && (
                  <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                    <path d="M1.5 4L3.2 5.7L6.5 2.5" stroke="white" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </span>
              <span className="truncate">{colFilterLabel(openColFilter, value)}</span>
            </button>
          )
        })}
        {matchingColOptions(openColFilter, colFilterQuery).length === 0 && (
          <p className="px-3 py-4 text-center text-[12px]" style={{ color: 'var(--c-text-3)' }}>
            Sin valores
          </p>
        )}
      </div>
    </div>,
    document.body,
  )

  const columnasPicker = (
    <div className="relative" ref={colPickerRef}>
      <button
        type="button"
        onClick={() => setShowColPicker(v => !v)}
        className="flex items-center gap-1.5 text-[12px] font-medium px-3 py-1.5 rounded-lg transition-all"
        style={{
          border: `1px solid ${showColPicker ? 'rgba(0,174,142,0.4)' : 'var(--c-border)'}`,
          background: showColPicker ? 'rgba(0,174,142,0.08)' : 'transparent',
          color: showColPicker ? 'var(--c-accent)' : 'var(--c-text-2)',
          cursor: 'pointer',
        }}
      >
        <Columns3 size={13} />
        Columnas
        {visibleCols.length < COLS.length && (
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full"
            style={{ background: 'rgba(0,174,142,0.15)', color: 'var(--c-accent)' }}>
            {visibleCols.length}
          </span>
        )}
      </button>
      {showColPicker && colMenuPos && createPortal(
        <div
          ref={colMenuRef}
          className="rounded-xl"
          style={{
            position: 'fixed',
            top: colMenuPos.top,
            right: colMenuPos.right,
            zIndex: 10050,
            minWidth: 200,
            maxHeight: 360,
            overflowY: 'auto',
            background: 'var(--c-surface)',
            border: '1px solid var(--c-border)',
            boxShadow: '0 8px 24px rgba(0,0,0,0.14)',
          }}
        >
          <div className="px-3 py-2" style={{ borderBottom: '1px solid var(--c-border)' }}>
            <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--c-text-3)' }}>
              Columnas visibles
            </p>
          </div>
          <div className="py-1">
            {COLS.map(col => {
              const on = visibleCols.includes(col.id)
              return (
                <button key={col.id} type="button" onClick={() => toggleCol(col.id)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[12px] transition-colors"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: on ? 'var(--c-text-1)' : 'var(--c-text-3)' }}>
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
        </div>,
        document.body
      )}
    </div>
  )

  const plantillasPanel = (
    <div className="relative" ref={panelRef}>
      <button
        onClick={() => setPanelFavs(v => !v)}
        className="flex items-center gap-1.5 text-[12px] font-medium px-3 py-1.5 rounded-lg transition-all"
        style={{
          border: `1px solid ${panelFavs || plantillaActivaId ? 'rgba(0,174,142,0.4)' : 'var(--c-border)'}`,
          background: panelFavs || plantillaActivaId ? 'rgba(0,174,142,0.08)' : 'transparent',
          color: panelFavs || plantillaActivaId ? 'var(--c-accent)' : 'var(--c-text-2)',
          cursor: 'pointer',
        }}>
        {favoritos.length > 0 || plantillaActivaId
          ? <BookmarkCheck size={13} />
          : <Bookmark size={13} />}
        <span className="hidden sm:inline">Plantillas</span>
        {favoritos.length > 0 && (
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full"
            style={{ background: 'rgba(0,174,142,0.15)', color: 'var(--c-accent)' }}>
            {favoritos.length}
          </span>
        )}
      </button>

      {panelFavs && plantillasMenuPos && createPortal(
        <div
          ref={plantillasMenuRef}
          className="rounded-xl shadow-xl overflow-hidden plantillas-dropdown"
          style={{
            position: 'fixed',
            top: plantillasMenuPos.top,
            right: plantillasMenuPos.right,
            zIndex: 10050,
            width: Math.min(340, window.innerWidth - 24),
            background: 'var(--c-surface)',
            border: '1px solid var(--c-border)',
          }}
        >

          <div className="p-3" style={{ borderBottom: '1px solid var(--c-border)' }}>
            <p className="text-[10px] font-semibold uppercase tracking-widest mb-1"
              style={{ color: 'var(--c-text-3)' }}>
              {editandoId != null ? 'Editar plantilla' : 'Guardar plantilla actual'}
            </p>
            <p className="text-[10px] mb-2" style={{ color: 'var(--c-text-3)' }}>
              {editandoId != null
                ? 'Se actualizará con el estado actual: filtros de columna, columnas, orden y vista'
                : 'Incluye filtros de columna, columnas, orden y vista'}
            </p>
            <div className="flex gap-2">
              <input
                value={nombreNuevo}
                onChange={e => setNombreNuevo(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleGuardarPlantilla()}
                placeholder="Nombre de la plantilla…"
                className="flex-1 text-[12px] px-2.5 py-1.5 rounded-lg"
                style={{
                  background: 'var(--c-surface-2)', border: '1px solid var(--c-border)',
                  color: 'var(--c-text-1)', outline: 'none',
                }}
              />
              <button
                onClick={handleGuardarPlantilla}
                disabled={guardando || !nombreNuevo.trim()}
                className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg text-white disabled:opacity-40"
                style={{ background: '#00ae8e', border: 'none', cursor: 'pointer' }}>
                {guardando ? '…' : editandoId != null ? 'Actualizar' : 'Guardar'}
              </button>
              {editandoId != null && (
                <button
                  type="button"
                  onClick={cancelarEdicion}
                  className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg"
                  style={{
                    background: 'transparent', border: '1px solid var(--c-border)',
                    color: 'var(--c-text-3)', cursor: 'pointer',
                  }}>
                  Cancelar
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1 mt-2">
              {busqueda && (
                <span className="text-[10px] px-2 py-0.5 rounded-full"
                  style={{ background: 'var(--c-surface-2)', color: 'var(--c-text-3)', border: '1px solid var(--c-border)' }}>
                  "{busqueda}"
                </span>
              )}
              {FILTERABLE_COLS.map(col => {
                const vals = colFilters[col]
                if (!vals?.length) return null
                return (
                  <span key={col} className="text-[10px] px-2 py-0.5 rounded-full"
                    style={{ background: 'rgba(0,174,142,0.1)', color: 'var(--c-accent)', border: '1px solid rgba(0,174,142,0.2)' }}>
                    {COL_FILTER_LABELS[col]}: {vals.length === 1 ? colFilterLabel(col, vals[0]) : `${vals.length} valores`}
                  </span>
                )
              })}
              <span className="text-[10px] px-2 py-0.5 rounded-full"
                style={{ background: 'var(--c-surface-2)', color: 'var(--c-text-3)', border: '1px solid var(--c-border)' }}>
                {visibleCols.length}/{COLS.length} columnas
              </span>
              {sortKey && (
                <span className="text-[10px] px-2 py-0.5 rounded-full"
                  style={{ background: 'var(--c-surface-2)', color: 'var(--c-text-3)', border: '1px solid var(--c-border)' }}>
                  Orden: {sortKey} {sortDir}
                </span>
              )}
              <span className="text-[10px] px-2 py-0.5 rounded-full"
                style={{ background: 'var(--c-surface-2)', color: 'var(--c-text-3)', border: '1px solid var(--c-border)' }}>
                Vista: {view}
              </span>
            </div>
          </div>

          <div style={{ maxHeight: 260, overflowY: 'auto' }}>
            {favoritos.length === 0 ? (
              <p className="text-[12px] px-4 py-5 text-center" style={{ color: 'var(--c-text-3)' }}>
                Aún no tienes plantillas guardadas
              </p>
            ) : favoritos.map(fav => {
              const activa = plantillaActivaId === fav.id
              return (
              <div key={fav.id}
                className="flex items-center justify-between px-3 py-2.5 transition-colors"
                style={{
                  borderBottom: '1px solid var(--c-border)',
                  background: activa
                    ? 'rgba(0,174,142,0.08)'
                    : editandoId === fav.id
                      ? 'rgba(0,174,142,0.06)'
                      : 'transparent',
                  boxShadow: activa ? 'inset 3px 0 0 var(--c-accent)' : undefined,
                }}
                onMouseEnter={e => {
                  if (!activa && editandoId !== fav.id) {
                    (e.currentTarget as HTMLDivElement).style.background = 'var(--c-surface-2)'
                  }
                }}
                onMouseLeave={e => {
                  (e.currentTarget as HTMLDivElement).style.background = activa
                    ? 'rgba(0,174,142,0.08)'
                    : editandoId === fav.id
                      ? 'rgba(0,174,142,0.06)'
                      : 'transparent'
                }}>
                <div className="flex-1 min-w-0 mr-2">
                  <p className="text-[12px] font-medium truncate" style={{ color: 'var(--c-text-1)' }}>
                    {fav.nombre}
                    {fav.es_default && (
                      <span className="ml-1.5 text-[10px] font-semibold" style={{ color: '#d97706' }}>
                        · predeterminada
                      </span>
                    )}
                    {activa && (
                      <span className="ml-1.5 text-[10px] font-semibold" style={{ color: 'var(--c-accent)' }}>
                        · aplicada
                      </span>
                    )}
                    {!activa && editandoId === fav.id && (
                      <span className="ml-1.5 text-[10px] font-semibold" style={{ color: 'var(--c-accent)' }}>
                        (editando)
                      </span>
                    )}
                  </p>
                  <p className="text-[10px] mt-0.5 truncate" style={{ color: 'var(--c-text-3)' }}>
                    {resumenPlantilla(fav)}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {activa ? (
                    <button
                      onClick={limpiarVista}
                      className="flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-lg"
                      style={{
                        background: 'var(--c-surface)',
                        color: 'var(--c-text-2)',
                        border: '1px solid var(--c-border)',
                        cursor: 'pointer',
                      }}
                      title="Quitar plantilla y restablecer vista"
                    >
                      <RotateCcw size={11} />
                      Limpiar
                    </button>
                  ) : (
                    <button
                      onClick={() => aplicarPlantilla(fav)}
                      className="text-[11px] font-semibold px-2 py-1 rounded-lg"
                      style={{ background: 'rgba(0,174,142,0.1)', color: 'var(--c-accent)', border: '1px solid rgba(0,174,142,0.2)', cursor: 'pointer' }}>
                      Aplicar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation()
                      void handleMarcarDefault(fav)
                    }}
                    title={fav.es_default ? 'Quitar como predeterminada' : 'Marcar como predeterminada al iniciar sesión'}
                    className="p-1 rounded-lg transition-colors"
                    style={{
                      background: fav.es_default ? 'rgba(217,119,6,0.12)' : 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: fav.es_default ? '#d97706' : 'var(--c-text-3)',
                    }}
                  >
                    <Star size={12} fill={fav.es_default ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    onClick={() => iniciarEdicion(fav)}
                    title="Editar plantilla"
                    className="p-1 rounded-lg transition-colors"
                    style={{
                      background: editandoId === fav.id ? 'rgba(0,174,142,0.12)' : 'none',
                      border: 'none', cursor: 'pointer',
                      color: editandoId === fav.id ? 'var(--c-accent)' : 'var(--c-text-3)',
                    }}
                    onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-accent)'}
                    onMouseLeave={e => {
                      (e.currentTarget as HTMLButtonElement).style.color =
                        editandoId === fav.id ? 'var(--c-accent)' : 'var(--c-text-3)'
                    }}>
                    <Pencil size={12} />
                  </button>
                  <button
                    onClick={() => confirmarEliminarPlantilla(fav)}
                    className="p-1 rounded-lg transition-colors"
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-text-3)' }}
                    onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-red)'}
                    onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-3)'}>
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
              )
            })}
          </div>

          {favoritos.length > 0 && (
            <div className="px-3 py-2.5 flex items-center justify-end"
              style={{ borderTop: '1px solid var(--c-border)', background: 'var(--c-surface-2)' }}>
              <button
                type="button"
                onClick={eliminarTodasPlantillas}
                className="flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg"
                style={{
                  background: 'transparent', border: '1px solid rgba(239,68,68,0.25)',
                  color: '#ef4444', cursor: 'pointer',
                }}
              >
                <Trash2 size={12} />
                Eliminar todas
              </button>
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  )

  const pageToolbar = (
    <div className="relative flex items-center gap-3 px-5 py-2.5">
      <div className="flex-shrink-0 min-w-[140px] z-[1]">
        <p
          className="text-[15px] font-bold leading-tight"
          style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}
        >
          Precios
        </p>
        <p className="text-[11px] mt-0.5 toolbar-title-sub" style={{ color: 'var(--c-text-3)' }}>
          {loading
            ? 'Cargando…'
            : view === 'dashboard'
              ? 'Resumen y métricas'
              : view === 'tendencias'
                ? 'Evolución de precios'
                : 'Tabla de combinaciones'}
        </p>
      </div>

      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 hidden sm:block">
        <div className="flex rounded-lg overflow-hidden" style={{ border: '1px solid var(--c-border)' }}>
          {([
            { key: 'dashboard',  icon: <LayoutDashboard size={13} />, label: 'Dashboard' },
            { key: 'tabla',      icon: <List size={13} />,            label: 'Tabla' },
            { key: 'tendencias', icon: <BarChart2 size={13} />,       label: 'Tendencias' },
          ] as const).map(tab => (
            <button key={tab.key} onClick={() => cambiarVista(tab.key)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium transition-colors"
              style={{
                background: view === tab.key ? 'var(--c-accent)' : 'transparent',
                color: view === tab.key ? '#fff' : 'var(--c-text-3)',
                border: 'none', cursor: 'pointer',
              }}>
              {tab.icon}{tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0 ml-auto z-[1]">
        <div className="flex rounded-lg overflow-hidden sm:hidden" style={{ border: '1px solid var(--c-border)' }}>
          {([
            { key: 'dashboard',  icon: <LayoutDashboard size={13} /> },
            { key: 'tabla',      icon: <List size={13} /> },
            { key: 'tendencias', icon: <BarChart2 size={13} /> },
          ] as const).map(tab => (
            <button key={tab.key} onClick={() => cambiarVista(tab.key)}
              className="flex items-center justify-center px-2.5 py-1.5 transition-colors"
              style={{
                background: view === tab.key ? 'var(--c-accent)' : 'transparent',
                color: view === tab.key ? '#fff' : 'var(--c-text-3)',
                border: 'none', cursor: 'pointer',
              }}>
              {tab.icon}
            </button>
          ))}
        </div>

        <div className="w-px h-5 mx-0.5" style={{ background: 'var(--c-border)' }} />

        <ThemeToggle />
      </div>
    </div>
  )

  const tablaFill =
    view === 'tabla' && !loading && registrosVista.length > 0

  return (
    <>
    <Layout hideNavbar toolbar={pageToolbar} fillHeight={tablaFill}>
      {view === 'dashboard' && (
        <DashboardView
          onVerTabla={abrirTablaDesdeDashboard}
          registros={registrosConFicha}
          loading={loading}
        />
      )}
      {view === 'tendencias' && (
        <TendenciasView
          key={tendenciasCtx ? `sel-${tendenciasCtx.clienteIds.join('-')}` : 'all'}
          registros={tendenciasCtx?.registros ?? registrosConFicha}
          initialClienteIds={tendenciasCtx?.clienteIds}
        />
      )}
      {view === 'tabla' && loading ? (
        <div className="flex items-center justify-center py-20">
          <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>Cargando…</p>
        </div>
      ) : view === 'tabla' && registrosVista.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center"
            style={{ background: 'rgba(0,174,142,0.08)', border: '1px solid rgba(0,174,142,0.15)' }}>
            <TrendingUp size={24} style={{ color: 'var(--c-accent)' }} />
          </div>
          <div className="text-center">
            <p className="text-[15px] font-semibold mb-1" style={{ color: 'var(--c-text-1)' }}>
              {filtroVendedor === 'mio' && registros.length > 0
                ? 'No tienes combinaciones propias'
                : 'No hay combinaciones registradas'}
            </p>
            <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>
              {filtroVendedor === 'mio' && registros.length > 0
                ? 'Cambia a «Ver todos» para ver el resto, o crea una nueva'
                : 'Crea la primera combinación de precio para comenzar'}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap justify-center">
            {filtroVendedor === 'mio' && registros.length > 0 && (
              <button
                type="button"
                onClick={() => setFiltroVendedor('todos')}
                className="flex items-center gap-2 px-4 py-2 text-[13px] font-semibold rounded-lg"
                style={{
                  background: 'transparent',
                  border: '1px solid var(--c-border)',
                  color: 'var(--c-text-1)',
                  cursor: 'pointer',
                }}
              >
                Ver todos
              </button>
            )}
            {['vendedor', 'administrador'].includes(usuario?.rol || '') && (
              <button onClick={() => navigate('/precios/nuevo')}
                className="flex items-center gap-2 px-4 py-2 text-[13px] font-semibold rounded-lg text-white"
                style={{ background: '#00ae8e', boxShadow: '0 3px 10px rgba(0,174,142,0.35)', border: 'none', cursor: 'pointer' }}>
                <Plus size={14} /> Crear combinación
              </button>
            )}
          </div>
        </div>
      ) : view === 'tabla' ? (
        <div
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
          style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: 12, boxShadow: 'var(--c-card-shadow)' }}
        >

          <div
            className="px-3 py-2.5 flex flex-wrap items-center gap-2 flex-shrink-0"
            style={{ borderBottom: (colFiltersActivos > 0 || sortKey || soloFicha) ? 'none' : '1px solid var(--c-border)' }}
          >
            <div className="flex-1 min-w-[180px]">
              <PreciosSmartSearch />
            </div>
            {!loading && (
              <div
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg flex-shrink-0"
                style={{
                  background: filtrados.length !== registrosVista.length
                    ? 'rgba(0,174,142,0.1)'
                    : 'var(--c-surface-2)',
                  border: `1px solid ${filtrados.length !== registrosVista.length
                    ? 'rgba(0,174,142,0.28)'
                    : 'var(--c-border)'}`,
                }}
                title="Resultados visibles en la tabla"
              >
                <span
                  className="text-[13px] font-bold tabular-nums"
                  style={{ color: 'var(--c-text-1)', fontFamily: 'Red Hat Display, sans-serif' }}
                >
                  {filtrados.length.toLocaleString('es-MX')}
                </span>
                <span className="text-[11px] font-medium" style={{ color: 'var(--c-text-2)' }}>
                  {filtrados.length === registrosVista.length
                    ? `combinación${registrosVista.length === 1 ? '' : 'es'}${filtroVendedor === 'mio' ? ' (mías)' : ''}`
                    : `de ${registrosVista.length.toLocaleString('es-MX')}`}
                </span>
              </div>
            )}
            <div className="flex items-center gap-2 flex-shrink-0">
              {puedeFiltrarVendedor && (
                <div
                  className="flex items-center rounded-lg overflow-hidden"
                  style={{ border: '1px solid var(--c-border)', background: 'var(--c-surface-2)' }}
                >
                  {(['mio', 'todos'] as const).map(opt => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setFiltroVendedor(opt)}
                      className="px-3 py-1.5 text-[11px] font-semibold transition-all"
                      style={{
                        background: filtroVendedor === opt ? 'var(--c-accent)' : 'transparent',
                        color: filtroVendedor === opt ? '#fff' : 'var(--c-text-3)',
                        border: 'none',
                        cursor: 'pointer',
                      }}
                    >
                      {opt === 'mio'
                        ? <><span className="sm:hidden">Míos</span><span className="hidden sm:inline">Mis registros</span></>
                        : <><span className="sm:hidden">Todos</span><span className="hidden sm:inline">Ver todos</span></>}
                    </button>
                  ))}
                </div>
              )}
              {plantillasPanel}
              {['vendedor', 'administrador'].includes(usuario?.rol || '') && (
                <button
                  type="button"
                  onClick={() => navigate('/precios/nuevo')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium rounded-lg transition-colors"
                  style={{
                    background: 'var(--c-accent)',
                    color: '#fff',
                    border: '1px solid var(--c-accent)',
                    cursor: 'pointer',
                  }}
                  onMouseEnter={e => {
                    (e.currentTarget as HTMLButtonElement).style.filter = 'brightness(1.06)'
                  }}
                  onMouseLeave={e => {
                    (e.currentTarget as HTMLButtonElement).style.filter = 'none'
                  }}
                >
                  <Plus size={13} /> <span className="hidden sm:inline">Nueva combinación</span>
                </button>
              )}
              {columnasPicker}
            </div>
          </div>

          {(colFiltersActivos > 0 || sortKey || soloFicha) && (
            <div
              className="px-3 pb-2.5 pt-0 flex flex-wrap items-center gap-1.5 flex-shrink-0"
              style={{ borderBottom: '1px solid var(--c-border)' }}
            >
              {soloFicha && (
                <button
                  type="button"
                  onClick={() => { userTouchedFilters.current = true; setSoloFicha(false) }}
                  className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full"
                  style={{
                    background: 'rgba(0,174,142,0.1)',
                    color: 'var(--c-accent)',
                    border: '1px solid rgba(0,174,142,0.2)',
                    cursor: 'pointer',
                  }}
                  title="Quitar filtro"
                >
                  Solo combinaciones
                  <X size={10} className="flex-shrink-0" />
                </button>
              )}
              {FILTERABLE_COLS.map(col => {
                const vals = colFilters[col]
                if (!vals?.length) return null
                const label = COLS.find(c => c.id === col)?.label || col
                return (
                  <button
                    key={col}
                    type="button"
                    onClick={() => clearColFilter(col)}
                    className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full max-w-[220px]"
                    style={{
                      background: 'rgba(0,174,142,0.1)',
                      color: 'var(--c-accent)',
                      border: '1px solid rgba(0,174,142,0.2)',
                      cursor: 'pointer',
                    }}
                    title="Quitar filtro"
                  >
                    <span className="truncate">
                      {label}: {vals.length === 1 ? colFilterLabel(col, vals[0]) : `${vals.length} valores`}
                    </span>
                    <X size={10} className="flex-shrink-0" />
                  </button>
                )
              })}
              {(colFiltersActivos > 0 || soloFicha) && (
                <button
                  type="button"
                  onClick={clearAllColFilters}
                  className="text-[11px] font-semibold px-2 py-0.5"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-text-3)' }}
                >
                  Limpiar columnas
                </button>
              )}
              {sortKey && (
                <button
                  type="button"
                  onClick={clearSort}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full"
                  style={{
                    background: 'none',
                    border: '1px solid var(--c-border)',
                    cursor: 'pointer',
                    color: 'var(--c-text-3)',
                  }}
                  title="Quitar orden de columnas"
                >
                  <X size={10} /> Quitar orden
                </button>
              )}
            </div>
          )}

          {cruceAviso && (
            <div
              className="mx-3 mb-2 px-3 py-2 rounded-lg flex items-start gap-2 text-[12px]"
              style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: 'var(--c-text-1)' }}
            >
              <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" style={{ color: '#ef4444' }} />
              <span className="flex-1">{cruceAviso}</span>
              <button
                type="button"
                onClick={() => setCruceAviso(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-text-3)', padding: 0 }}
                aria-label="Cerrar aviso"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {selectedCount > 0 && (
            <div
              className="mx-3 mb-2 px-3 py-2 rounded-lg flex flex-wrap items-center gap-2.5 flex-shrink-0"
              style={{
                background: 'rgba(0,174,142,0.08)',
                border: '1px solid rgba(0,174,142,0.22)',
              }}
            >
              <span className="text-[12px] font-semibold" style={{ color: 'var(--c-accent)' }}>
                {selectedCount} seleccionada{selectedCount !== 1 ? 's' : ''}
              </span>
              <button
                type="button"
                onClick={verTendenciasSeleccion}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold text-white"
                style={{ background: 'var(--c-accent)', border: 'none', cursor: 'pointer' }}
              >
                <BarChart2 size={12} />
                Ver tendencias
              </button>
              <button
                type="button"
                onClick={clearSelection}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold"
                style={{
                  background: 'none',
                  border: '1px solid var(--c-border)',
                  cursor: 'pointer',
                  color: 'var(--c-text-3)',
                }}
              >
                Limpiar
              </button>
            </div>
          )}

          <div ref={tablaContainerRef} className="flex-1 min-h-0 flex flex-col">
          <TableScroll axes="xy" className="flex-1 min-h-0" syncKey={tableMinWidth}>
            <table
              className="text-sm"
              style={{
                width: tableMinWidth,
                minWidth: tableMinWidth,
                tableLayout: 'fixed',
              }}
            >
              <colgroup>
                <col style={{ width: SELECT_COL_WIDTH }} />
                {COLS.filter(c => visibleCols.includes(c.id)).map(col => (
                  <col key={col.id} style={{ width: COL_WIDTH[col.id] }} />
                ))}
                <col style={{ width: 28 }} />
                <col style={{ width: 28 }} />
              </colgroup>
              <thead>
                <tr>
                  <th style={{ ...thStyle, width: SELECT_COL_WIDTH, textAlign: 'center', padding: '10px 6px' }}>
                    <RowCheckbox
                      checked={allVisibleSelected}
                      indeterminate={someVisibleSelected}
                      onToggle={() => toggleAllVisible()}
                      ariaLabel="Seleccionar todas las filas visibles"
                    />
                  </th>
                  {colVisible('id') && <th style={{ ...thStyle, width: COL_WIDTH.id }}>#</th>}
                  {colVisible('material') && renderFilterHeader('material', 'Material', 'material')}
                  {colVisible('cliente') && renderFilterHeader('cliente', 'Cliente', 'cliente')}
                  {colVisible('ship_to') && renderFilterHeader('ship_to', 'Ship To', 'ship_to')}
                  {colVisible('vendedor') && renderFilterHeader('vendedor', 'Vendedor', 'vendedor')}
                  {colVisible('personnel') && renderFilterHeader('personnel', 'Personnel No.')}
                  {colVisible('precio_ref') && (
                    <th style={{ ...thStyle, textAlign: 'right', cursor: 'pointer' }} onClick={() => handleSort('precio_ref')}>
                      Precio YSD549 <SortIcon col="precio_ref" sortKey={sortKey} sortDir={sortDir} />
                    </th>
                  )}
                  {colVisible('base') && <th style={{ ...thStyle, textAlign: 'right' }}>Precio base</th>}
                  {colVisible('costo_var') && <th style={{ ...thStyle, textAlign: 'right' }}>Costo Var.</th>}
                  {colVisible('ganancia') && (
                    <th style={{ ...thStyle, textAlign: 'right', cursor: 'pointer' }} onClick={() => handleSort('porcentaje_ganancia')}>
                      % Gan. <SortIcon col="porcentaje_ganancia" sortKey={sortKey} sortDir={sortDir} />
                    </th>
                  )}
                  {colVisible('status') && renderFilterHeader('status', 'Estado', 'status')}
                  {colVisible('periodo') && (
                    <th style={{ ...thStyle, cursor: 'pointer' }} onClick={() => handleSort('periodo_inicio')}>
                      Periodo <SortIcon col="periodo_inicio" sortKey={sortKey} sortDir={sortDir} />
                    </th>
                  )}
                  {colVisible('bf') && renderFilterHeader('bf', 'Business Field')}
                  {colVisible('sbu') && renderFilterHeader('sbu', 'SBU')}
                  {colVisible('dist_ch') && renderFilterHeader('dist_ch', 'Dist. CH')}
                  <th style={{ ...thStyle, width: 28 }} />
                  <th style={{ ...thStyle, width: 28 }} />
                </tr>
              </thead>
              <tbody>
                {filtrados.length === 0 ? (
                  <tr>
                    <td colSpan={colCount} className="px-4 py-14 text-center">
                      <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>
                        Sin resultados para los filtros aplicados
                      </p>
                      {filtrosActivos > 0 && (
                        <button
                          onClick={() => {
                            usePreciosFilterStore.getState().clearAll()
                            clearAllColFilters()
                          }}
                          className="mt-2 text-[12px] font-medium"
                          style={{ color: 'var(--c-accent)', background: 'none', border: 'none', cursor: 'pointer' }}>
                          Limpiar filtros
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  <>
                    {virtualize && virtStart > 0 && (
                      <tr aria-hidden style={{ height: virtStart * ROW_H }}>
                        <td colSpan={colCount} style={{ padding: 0, border: 'none', height: virtStart * ROW_H, lineHeight: 0 }} />
                      </tr>
                    )}
                    {visibleRows.map((r, i) => {
                  const idx = virtStart + i
                  const selKey = getRegistroRowKey(r)
                  const isSelected = selectedKeysRef.current.has(selKey)
                  const s   = statusConfig[r.status] || statusConfig.borrador
                  const pct = parseFloat(r.porcentaje_ganancia || '0')
                  const min = parseFloat(r.ganancia_minima_pct  || '0')
                  const rowKey = r.id != null
                    ? `ficha-${r.id}`
                    : `cruce-${idx}-${r.ship_to || ''}-${r.material_codigo || ''}-${r.personnel_no || ''}`
                  const hov = hoveredId === rowKey
                  return (
                    <tr key={rowKey} className="cursor-pointer"
                      title="Clic para seleccionar · Doble clic para abrir"
                      style={{
                        height: virtualize ? ROW_H : undefined,
                        maxHeight: virtualize ? ROW_H : undefined,
                        borderBottom: '1px solid var(--c-row-border)',
                        background: isSelected
                          ? 'rgba(0,174,142,0.08)'
                          : hov ? 'var(--c-row-hover)' : 'var(--c-surface)',
                      }}
                      onClick={e => handleRowClick(r, idx, e)}
                      onDoubleClick={() => handleRowDoubleClick(r)}
                      onMouseEnter={() => setHoveredId(rowKey)}
                      onMouseLeave={() => setHoveredId(null)}>
                      <td
                        className="px-1 py-2.5 text-center"
                        style={{ verticalAlign: 'middle', width: SELECT_COL_WIDTH }}
                        onClick={e => e.stopPropagation()}
                      >
                        <RowCheckbox
                          checked={isSelected}
                          onToggle={shiftKey => toggleRowSelection(r, idx, shiftKey)}
                          ariaLabel={`Seleccionar ${r.cliente} — ${r.material}`}
                        />
                      </td>
                      {colVisible('id') && (
                        <td
                          className={`${CELL_PAD} text-[11px] font-mono tabular-nums text-center`}
                          style={{ ...tdStyle, color: 'var(--c-text-3)' }}
                          title={r.id != null ? `Ficha #${r.id}` : 'Sin ficha de precio'}
                        >
                          {idx + 1}
                        </td>
                      )}
                      {colVisible('material') && (
                        <td className={CELL_PAD} style={tdStyle}>
                          <div className="text-[12px] font-semibold truncate" style={{ color: 'var(--c-text-1)' }}>{r.material}</div>
                          <div className="text-[10px] mt-0.5 font-mono truncate" style={{ color: 'var(--c-text-3)' }}>{r.material_codigo}</div>
                        </td>
                      )}
                      {colVisible('cliente') && (
                        <td className={CELL_PAD} style={tdStyle}>
                          <div className="text-[12px] truncate" style={{ color: 'var(--c-text-2)' }}>{r.cliente}</div>
                          <div className="text-[10px] mt-0.5 truncate" style={{ color: 'var(--c-text-3)' }}>{r.punto_entrega}</div>
                        </td>
                      )}
                      {colVisible('ship_to') && (
                        <td className={CELL_PAD} style={tdStyle}>
                          <div className="text-[12px] font-mono truncate" style={{ color: 'var(--c-text-2)' }}>
                            {r.ship_to || '—'}
                          </div>
                        </td>
                      )}
                      {colVisible('vendedor') && (
                        <td className={CELL_PAD} style={tdStyle}>
                          <div className="text-[12px] truncate" style={{ color: 'var(--c-text-2)' }}>{r.vendedor}</div>
                          {r.vendedor_ysd && r.vendedor_ysd !== r.vendedor && (
                            <div className="text-[10px] mt-0.5 truncate" style={{ color: 'var(--c-text-3)' }}>
                              YSD: {r.vendedor_ysd}
                            </div>
                          )}
                        </td>
                      )}
                      {colVisible('personnel') && (
                        <td className={CELL_PAD} style={tdStyle}>
                          <div className="text-[12px] font-mono truncate" style={{ color: 'var(--c-text-2)' }}>
                            {r.personnel_no || '—'}
                          </div>
                          {r.name_of_emp && (
                            <div className="text-[10px] mt-0.5 truncate" style={{ color: 'var(--c-text-3)' }}>
                              {r.name_of_emp}
                            </div>
                          )}
                        </td>
                      )}
                      {colVisible('precio_ref') && (
                        <td className={`${CELL_PAD} text-right`} style={tdStyle}>
                          <CurrencyAmount amount={r.precio_ref} currency={r.moneda_ysd} semibold />
                        </td>
                      )}
                      {colVisible('base') && (
                        <td className={`${CELL_PAD} text-right`} style={tdStyle}>
                          <CurrencyAmount amount={r.precio_base} currency={r.moneda_base} />
                        </td>
                      )}
                      {colVisible('costo_var') && (
                        <td className={`${CELL_PAD} text-right text-[12px]`} style={{ ...tdStyle, color: 'var(--c-text-2)' }}>
                          <span className="tabular-nums truncate block">{fmt(r.costo_variable)}</span>
                        </td>
                      )}
                      {colVisible('ganancia') && (
                        <td className={`${CELL_PAD} text-right text-[12px] font-bold`}
                          style={{ ...tdStyle, color: pct >= min ? 'var(--c-green)' : 'var(--c-red)' }}>
                          <span className="tabular-nums truncate block">{fmtPct(r.porcentaje_ganancia)}</span>
                        </td>
                      )}
                      {colVisible('status') && (
                        <td className={CELL_PAD} style={tdStyle}>
                          <span className="inline-flex max-w-full items-center text-[10px] font-bold px-2 py-1 rounded-full uppercase tracking-wider truncate"
                            style={{ background: s.bg, color: s.color }}>
                            {s.label}
                          </span>
                        </td>
                      )}
                      {colVisible('periodo') && (
                        <td className={CELL_PAD} style={tdStyle}>
                          {(() => {
                            const exp = getExpiryInfo(r.periodo_fin)
                            return (
                              <div className="flex items-baseline gap-1.5 min-w-0 overflow-hidden">
                                <span className="text-[12px] font-medium truncate" style={{ color: 'var(--c-text-1)' }}>
                                  {formatPeriodo(r.periodo_inicio)}
                                </span>
                                {exp && (
                                  <span
                                    className="text-[11px] font-semibold tabular-nums flex-shrink-0"
                                    style={{ color: exp.color }}
                                    title={
                                      exp.label.startsWith('−')
                                        ? `Vencido hace ${exp.label.slice(1)}`
                                        : `${exp.label} restantes`
                                    }
                                  >
                                    {exp.label}
                                  </span>
                                )}
                              </div>
                            )
                          })()}
                        </td>
                      )}
                      {colVisible('bf') && (
                        <td className={CELL_PAD} style={tdStyle}>
                          <div className="text-[12px] truncate" style={{ color: 'var(--c-text-2)' }}>
                            {r.business_field || '—'}
                          </div>
                        </td>
                      )}
                      {colVisible('sbu') && (
                        <td className={CELL_PAD} style={tdStyle}>
                          <div className="text-[12px] truncate" style={{ color: 'var(--c-text-2)' }}>
                            {r.sbu || '—'}
                          </div>
                        </td>
                      )}
                      {colVisible('dist_ch') && (
                        <td className={CELL_PAD} style={tdStyle}>
                          <div className="text-[12px] font-mono truncate" style={{ color: 'var(--c-text-2)' }}>
                            {r.dist_ch || '—'}
                          </div>
                        </td>
                      )}
                      <td className="px-1.5 py-2.5 w-8" style={{ verticalAlign: 'middle' }}
                        onClick={e => {
                          e.stopPropagation()
                          if (r.fk_cliente == null || r.fk_material == null) return
                          navigate(`/precios/movimientos?clienteId=${r.fk_cliente}&materialId=${r.fk_material}&clienteNombre=${encodeURIComponent(r.cliente)}&materialNombre=${encodeURIComponent(r.material)}`)
                        }}>
                        {r.id != null && r.fk_cliente != null && r.fk_material != null ? (
                          <BarChart2 size={13} className="transition-all duration-150"
                            style={{ color: 'var(--c-accent)', opacity: hov ? 0.7 : 0 }} />
                        ) : null}
                      </td>
                      <td className="px-1.5 py-2.5 w-8" style={{ verticalAlign: 'middle' }}>
                        <ArrowRight size={13} className="transition-all duration-150"
                          style={{ color: 'var(--c-accent)', opacity: hov ? 1 : 0, transform: hov ? 'translateX(0)' : 'translateX(-4px)' }} />
                      </td>
                    </tr>
                  )
                })}
                    {virtualize && virtEnd < filtrados.length && (
                      <tr aria-hidden style={{ height: (filtrados.length - virtEnd) * ROW_H }}>
                        <td
                          colSpan={colCount}
                          style={{ padding: 0, border: 'none', height: (filtrados.length - virtEnd) * ROW_H, lineHeight: 0 }}
                        />
                      </tr>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </TableScroll>
          </div>
        </div>
      ) : null}
    </Layout>
    {colFilterPanel}
    <ConfirmDialog
      open={confirmDialog != null}
      title={confirmDialog?.title ?? ''}
      message={confirmDialog?.message ?? ''}
      confirmLabel="Eliminar"
      cancelLabel="Cancelar"
      danger
      onConfirm={() => confirmDialog?.onConfirm()}
      onCancel={() => setConfirmDialog(null)}
    />
    </>
  )
}
