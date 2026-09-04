import { useEffect, useMemo, useState, useRef } from 'react'
import {
  Link2, ChevronUp, ChevronDown, ChevronsUpDown, ChevronLeft, ChevronRight,
  Columns3, CheckCircle2, AlertCircle, User,
} from 'lucide-react'
import Layout from '../../components/Layout'
import ThemeToggle from '../../components/ThemeToggle'
import ToolbarSearch from '../../components/ToolbarSearch'
import TableScroll from '../../components/TableScroll'
import ColumnFilterChips from '../../components/ColumnFilterChips'
import { useColumnFilters } from '../../hooks/useColumnFilters'
import api from '../../services/api'
import { useAuthStore } from '../../stores/authStore'
import { useSortPrefs } from '../../hooks/useSortPrefs'

type CruceColId =
  | 'ship_to' | 'ship_to_nombre' | 'material' | 'material_nombre'
  | 'precio_ref' | 'moneda' | 'business_field' | 'sbu'
  | 'personnel_no' | 'vendedor' | 'vendedor_email' | 'usuario_ok'

type CruceSortKey =
  | 'ship_to' | 'ship_to_nombre' | 'material' | 'material_nombre'
  | 'precio_ref' | 'moneda' | 'business_field' | 'personnel_no'
  | 'vendedor' | 'name_of_emp'

const COLS: { id: CruceColId; label: string; align?: 'left' | 'right' }[] = [
  { id: 'ship_to',         label: 'Ship To / Customer' },
  { id: 'ship_to_nombre',  label: 'Cliente' },
  { id: 'material',        label: 'Material' },
  { id: 'material_nombre', label: 'Descripción material' },
  { id: 'precio_ref',      label: 'Precio ref.', align: 'right' },
  { id: 'moneda',          label: 'Moneda' },
  { id: 'business_field',  label: 'BF' },
  { id: 'sbu',             label: 'SBU' },
  { id: 'personnel_no',    label: 'Personnel No.' },
  { id: 'vendedor',        label: 'Vendedor' },
  { id: 'vendedor_email',  label: 'Email' },
  { id: 'usuario_ok',      label: 'Usuario app' },
]

const DEFAULT_VISIBLE: CruceColId[] = [
  'ship_to', 'ship_to_nombre', 'material', 'material_nombre',
  'precio_ref', 'moneda', 'personnel_no', 'vendedor', 'usuario_ok',
]

const SORT_FOR_COL: Partial<Record<CruceColId, CruceSortKey>> = {
  ship_to: 'ship_to',
  ship_to_nombre: 'ship_to_nombre',
  material: 'material',
  material_nombre: 'material_nombre',
  precio_ref: 'precio_ref',
  moneda: 'moneda',
  business_field: 'business_field',
  personnel_no: 'personnel_no',
  vendedor: 'vendedor',
}

function useColumnPrefs(userId: number | undefined) {
  const key = userId ? `cruce_vendedor_cols_${userId}` : null
  const [visible, setVisible] = useState<CruceColId[]>(() => {
    if (!key) return DEFAULT_VISIBLE
    try {
      const saved = localStorage.getItem(key)
      if (saved) {
        const parsed = JSON.parse(saved) as CruceColId[]
        const valid = parsed.filter(id => COLS.some(c => c.id === id))
        if (valid.length > 0) return valid
      }
    } catch { /* ignore */ }
    return DEFAULT_VISIBLE
  })

  const toggle = (id: CruceColId) => {
    setVisible(prev => {
      const next = prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
      const result = next.length === 0 ? prev : next
      if (key) localStorage.setItem(key, JSON.stringify(result))
      return result
    })
  }

  return { visible, toggle }
}

interface Registro {
  id: number
  ship_to: string | null
  ship_to_nombre: string | null
  sold_to: string | null
  sold_to_nombre: string | null
  material: string | null
  material_nombre: string | null
  precio_ref: string | null
  moneda: string | null
  canal_distribucion: string | null
  customer: string | null
  customer_desc: string | null
  business_field: string | null
  sbu: string | null
  source_plant: string | null
  partner_func: string | null
  personnel_no: string | null
  name_of_emp: string | null
  vendedor_id: number | null
  vendedor_nombre: string | null
  vendedor_email: string | null
  usuario_encontrado: boolean
}

interface CruceResponse {
  registros: Registro[]
  total: number
  paginas: number
  pagina: number
  limit: number
}

const PAGE_SIZE = 50

const FILTERABLE_COLS: CruceColId[] = COLS.map(c => c.id)
const CRUCE_COL_LABELS = Object.fromEntries(COLS.map(c => [c.id, c.label])) as Record<CruceColId, string>

function getCruceColValues(r: Registro, col: CruceColId): string[] {
  const v = (s: string | null | undefined) => (s ? [s] : [])
  switch (col) {
    case 'ship_to': return v(r.ship_to)
    case 'ship_to_nombre': return v(r.ship_to_nombre || r.customer_desc)
    case 'material': return v(r.material)
    case 'material_nombre': return v(r.material_nombre)
    case 'precio_ref': return r.precio_ref ? [r.precio_ref] : []
    case 'moneda': return v(r.moneda)
    case 'business_field': return v(r.business_field)
    case 'sbu': return v(r.sbu)
    case 'personnel_no': return v(r.personnel_no)
    case 'vendedor': return v(r.vendedor_nombre)
    case 'vendedor_email': return v(r.vendedor_email)
    case 'usuario_ok': return [r.usuario_encontrado ? 'En app' : 'Solo SAP']
  }
}

function fmt(val: string | null) {
  if (val == null || val === '') return '—'
  const n = parseFloat(val)
  if (Number.isNaN(n)) return val
  return new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(n)
}

function SortIcon({ col, sortKey, sortDir }: { col: string; sortKey: string | null; sortDir: string }) {
  if (sortKey !== col) return <ChevronsUpDown size={11} style={{ opacity: 0.35, display: 'inline', marginLeft: 3 }} />
  return sortDir === 'asc'
    ? <ChevronUp size={11} style={{ display: 'inline', marginLeft: 3, color: 'var(--c-accent)' }} />
    : <ChevronDown size={11} style={{ display: 'inline', marginLeft: 3, color: 'var(--c-accent)' }} />
}

function cell(col: CruceColId, r: Registro) {
  switch (col) {
    case 'ship_to':
      return <span className="text-[11px] font-mono font-semibold" style={{ color: 'var(--c-accent)' }}>{r.ship_to || '—'}</span>
    case 'ship_to_nombre':
      return (
        <span className="text-xs block truncate" style={{ color: 'var(--c-text-1)', maxWidth: 180 }} title={r.ship_to_nombre || r.customer_desc || undefined}>
          {r.ship_to_nombre || r.customer_desc || '—'}
        </span>
      )
    case 'material':
      return <span className="text-[11px] font-mono font-semibold" style={{ color: 'var(--c-text-1)' }}>{r.material || '—'}</span>
    case 'material_nombre':
      return (
        <span className="text-xs block truncate" style={{ color: 'var(--c-text-2)', maxWidth: 200 }} title={r.material_nombre || undefined}>
          {r.material_nombre || '—'}
        </span>
      )
    case 'precio_ref':
      return <span className="text-xs font-mono font-semibold tabular-nums" style={{ color: 'var(--c-text-1)' }}>{fmt(r.precio_ref)}</span>
    case 'moneda':
      return <span className="text-[11px] font-semibold" style={{ color: 'var(--c-text-2)' }}>{r.moneda || '—'}</span>
    case 'business_field':
      return <span className="text-[11px]" style={{ color: 'var(--c-text-2)' }}>{r.business_field || '—'}</span>
    case 'sbu':
      return <span className="text-[11px]" style={{ color: 'var(--c-text-2)' }}>{r.sbu || '—'}</span>
    case 'personnel_no':
      return <span className="text-[11px] font-mono" style={{ color: 'var(--c-text-2)' }}>{r.personnel_no || '—'}</span>
    case 'vendedor':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--c-text-1)' }}>
          <User size={12} style={{ color: 'var(--c-text-3)' }} />
          {r.vendedor_nombre || r.name_of_emp || '—'}
        </span>
      )
    case 'vendedor_email':
      return <span className="text-[11px]" style={{ color: 'var(--c-text-3)' }}>{r.vendedor_email || '—'}</span>
    case 'usuario_ok':
      return r.usuario_encontrado ? (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
          style={{ background: 'rgba(22,163,74,0.1)', color: '#15803d' }}>
          <CheckCircle2 size={11} /> En app
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
          style={{ background: 'rgba(245,158,11,0.12)', color: '#b45309' }}>
          <AlertCircle size={11} /> Solo SAP
        </span>
      )
  }
}

export default function TablaCruceVendedor() {
  const { usuario } = useAuthStore()
  const [busqueda, setBusqueda] = useState('')
  const [soloUsuario, setSoloUsuario] = useState(false)
  const { sortKey, sortDir, handleSort } = useSortPrefs<CruceSortKey>('cruce_vendedor', 'ship_to', 'asc')
  const { visible: visibleCols, toggle: toggleCol } = useColumnPrefs(usuario?.id)

  const [data, setData] = useState<CruceResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pagina, setPagina] = useState(1)
  const [showColPicker, setShowColPicker] = useState(false)
  const colPickerRef = useRef<HTMLDivElement>(null)
  const isFirst = useRef(true)

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (colPickerRef.current && !colPickerRef.current.contains(e.target as Node)) {
        setShowColPicker(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const cargar = async (page = 1, q = busqueda) => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get('/catalogos/cruce-vendedor-ysd', {
        params: {
          page,
          limit: PAGE_SIZE,
          q: q || undefined,
          sort_by: sortKey || undefined,
          sort_dir: sortDir,
          solo_con_usuario: soloUsuario || undefined,
        },
      })
      setData(res.data)
    } catch {
      setError('No se pudo cargar el cruce YSD549 ↔ YSD499')
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { cargar(1) }, [])

  useEffect(() => {
    if (isFirst.current) { isFirst.current = false; return }
    const t = setTimeout(() => {
      setPagina(1)
      cargar(1, busqueda)
    }, 450)
    return () => clearTimeout(t)
  }, [busqueda, sortKey, sortDir, soloUsuario])

  const handlePagina = (p: number) => {
    setPagina(p)
    cargar(p)
  }

  const activeCols = COLS.filter(c => visibleCols.includes(c.id))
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
  } = useColumnFilters<CruceColId, Registro>({
    filterableCols: FILTERABLE_COLS,
    data: rawRegistros,
    getValues: getCruceColValues,
    colLabels: CRUCE_COL_LABELS,
  })

  const registros = useMemo(() => filterRows(rawRegistros), [rawRegistros, filterRows, colFiltersActivos])

  const thStyle: React.CSSProperties = {
    fontFamily: 'Assistant, sans-serif',
    color: 'var(--c-text-3)',
    background: 'var(--c-surface-2)',
    borderBottom: '1px solid var(--c-border)',
    textAlign: 'left',
    padding: '10px 14px',
    fontSize: '11px',
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
    position: 'sticky',
    top: 0,
    zIndex: 2,
    whiteSpace: 'nowrap',
    userSelect: 'none',
  }

  const pageToolbar = (
    <div className="flex flex-wrap items-center gap-3 px-5 py-2.5">
      <div className="flex-shrink-0 min-w-[160px]">
        <p className="text-[15px] font-bold leading-tight"
          style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}>
          Cruce vendedor
        </p>
        <p className="text-[11px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
          {loading
            ? 'Cargando…'
            : `${(data?.total ?? 0).toLocaleString('es-MX')} coincidencia${(data?.total ?? 0) === 1 ? '' : 's'} YSD549 ↔ YSD499`}
        </p>
      </div>
      <div className="flex-1 min-w-[200px] flex justify-center">
        <ToolbarSearch
          value={busqueda}
          onChange={setBusqueda}
          placeholder="Buscar cliente, material o vendedor…"
        />
      </div>
      <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
        {usuario?.rol !== 'vendedor' && (
          <button
            type="button"
            onClick={() => setSoloUsuario(v => !v)}
            className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg"
            style={{
              background: soloUsuario ? 'rgba(22,163,74,0.12)' : 'var(--c-surface-2)',
              color: soloUsuario ? '#15803d' : 'var(--c-text-2)',
              border: `1px solid ${soloUsuario ? 'rgba(22,163,74,0.3)' : 'var(--c-border)'}`,
              cursor: 'pointer',
            }}
            title="Solo filas con usuario activo en la app"
          >
            Solo en app
          </button>
        )}
        <div className="relative" ref={colPickerRef}>
          <button
            type="button"
            onClick={() => setShowColPicker(v => !v)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] font-medium rounded-lg"
            style={{
              background: showColPicker ? 'var(--c-accent)' : 'var(--c-surface-2)',
              color: showColPicker ? '#fff' : 'var(--c-text-2)',
              border: `1px solid ${showColPicker ? 'var(--c-accent)' : 'var(--c-border)'}`,
              cursor: 'pointer',
            }}
          >
            <Columns3 size={13} /> Columnas
          </button>
          {showColPicker && (
            <div
              className="absolute right-0 top-full mt-1.5 z-50 rounded-xl shadow-xl py-1.5"
              style={{
                background: 'var(--c-surface)',
                border: '1px solid var(--c-border)',
                minWidth: 200,
                maxHeight: 320,
                overflowY: 'auto',
              }}
            >
              {COLS.map(col => {
                const on = visibleCols.includes(col.id)
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => toggleCol(col.id)}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[12px]"
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: on ? 'var(--c-text-1)' : 'var(--c-text-3)',
                    }}
                  >
                    <span
                      className="flex items-center justify-center w-4 h-4 rounded flex-shrink-0"
                      style={{
                        background: on ? 'var(--c-accent)' : 'transparent',
                        border: `1.5px solid ${on ? 'var(--c-accent)' : 'var(--c-border)'}`,
                      }}
                    >
                      {on && <span style={{ color: '#fff', fontSize: 10, lineHeight: 1 }}>✓</span>}
                    </span>
                    {col.label}
                  </button>
                )
              })}
            </div>
          )}
        </div>
        <div className="w-px h-5" style={{ background: 'var(--c-border)' }} />
        <ThemeToggle />
      </div>
    </div>
  )

  return (
    <Layout hideNavbar toolbar={pageToolbar}>
      {colFilterPanel}
      <div
        className="rounded-xl px-3.5 py-2.5 mb-3 flex items-start gap-2.5"
        style={{
          background: 'rgba(0,174,142,0.06)',
          border: '1px solid rgba(0,174,142,0.15)',
        }}
      >
        <Link2 size={15} style={{ color: 'var(--c-accent)', marginTop: 2, flexShrink: 0 }} />
        <p className="text-[12px] leading-relaxed" style={{ color: 'var(--c-text-2)' }}>
          Solo se muestran filas donde <strong style={{ color: 'var(--c-text-1)' }}>YSD549</strong> (Ship To + Material)
          coincide con <strong style={{ color: 'var(--c-text-1)' }}>YSD499</strong> (Customer + Material).
          El vendedor sale de Personnel No. / Name of employee
          {usuario?.rol === 'vendedor' ? ' · filtrado a tu código de empleado' : ''}.
        </p>
      </div>

      {error && (
        <div
          className="rounded-xl px-4 py-2.5 text-[13px] mb-3"
          style={{ background: 'rgba(242,79,79,0.1)', border: '1px solid rgba(242,79,79,0.2)', color: 'var(--c-red)' }}
        >
          {error}
        </div>
      )}

      <div className="rounded-xl overflow-hidden" style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}>
        {loading && !data ? (
          <div className="flex items-center justify-center py-20">
            <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>Cargando coincidencias…</p>
          </div>
        ) : (data?.total ?? 0) === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 px-6 text-center">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center"
              style={{ background: 'rgba(0,174,142,0.08)', border: '1px solid var(--c-border)' }}
            >
              <Link2 size={20} style={{ color: 'var(--c-text-3)' }} />
            </div>
            <p className="text-[15px] font-semibold" style={{ color: 'var(--c-text-1)' }}>
              Sin coincidencias
            </p>
            <p className="text-[13px] max-w-md" style={{ color: 'var(--c-text-3)' }}>
              Sube YSD549 y YSD499 en Archivos SAP. Cuando Ship To + Material coincida con Customer + Material, aparecerán aquí con el vendedor.
            </p>
          </div>
        ) : (
          <>
            <ColumnFilterChips
              filterableCols={FILTERABLE_COLS}
              selectedValuesForCol={selectedValuesForCol}
              colFilterLabels={colFilterLabels}
              clearColFilter={clearColFilter}
              clearAllColFilters={clearAllColFilters}
            />
            <TableScroll>
              <table className="w-full text-sm" style={{ minWidth: Math.max(720, activeCols.length * 120) }}>
                <thead>
                  <tr>
                    {activeCols.map(col => {
                      const sk = SORT_FOR_COL[col.id]
                      return renderFilterHeader(col.id, col.label, {
                        thStyle: { ...thStyle, textAlign: col.align ?? 'left' },
                        align: col.align ?? 'left',
                        sortButton: sk ? (
                          <button
                            type="button"
                            onClick={() => handleSort(sk)}
                            className="inline-flex items-center"
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: 0, font: 'inherit' }}
                          >
                            {col.label}
                            <SortIcon col={sk} sortKey={sortKey} sortDir={sortDir} />
                          </button>
                        ) : undefined,
                      })
                    })}
                  </tr>
                </thead>
                <tbody>
                  {registros.length === 0 ? (
                    <tr>
                      <td colSpan={activeCols.length} className="px-4 py-10 text-center text-[13px]" style={{ color: 'var(--c-text-3)' }}>
                        Sin resultados para los filtros de columna
                      </td>
                    </tr>
                  ) : registros.map(r => (
                    <tr
                      key={`${r.id}-${r.personnel_no}`}
                      style={{ borderBottom: '1px solid var(--c-row-border)' }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'var(--c-row-hover)' }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
                    >
                      {activeCols.map(col => (
                        <td
                          key={col.id}
                          className="px-3.5 py-2.5"
                          style={{ textAlign: col.align ?? 'left', verticalAlign: 'middle' }}
                        >
                          {cell(col.id, r)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>

            {(data?.paginas ?? 1) > 1 && (
              <div
                className="px-4 py-3 flex items-center justify-between"
                style={{ borderTop: '1px solid var(--c-border)', background: 'var(--c-surface-2)' }}
              >
                <p className="text-[12px]" style={{ color: 'var(--c-text-3)' }}>
                  Pág. {data!.pagina} de {data!.paginas}
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pagina <= 1 || loading}
                    onClick={() => handlePagina(pagina - 1)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center disabled:opacity-35"
                    style={{
                      border: '1px solid var(--c-border)',
                      background: 'var(--c-surface)',
                      color: 'var(--c-text-2)',
                      cursor: pagina <= 1 ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <button
                    type="button"
                    disabled={pagina >= (data?.paginas ?? 1) || loading}
                    onClick={() => handlePagina(pagina + 1)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center disabled:opacity-35"
                    style={{
                      border: '1px solid var(--c-border)',
                      background: 'var(--c-surface)',
                      color: 'var(--c-text-2)',
                      cursor: pagina >= (data?.paginas ?? 1) ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Layout>
  )
}
