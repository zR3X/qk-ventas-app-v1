import { useEffect, useMemo, useState, useRef } from 'react'
import { BookOpen, ChevronUp, ChevronDown, ChevronsUpDown, ChevronLeft, ChevronRight, Columns3 } from 'lucide-react'
import Layout from '../../components/Layout'
import ThemeToggle from '../../components/ThemeToggle'
import ToolbarSearch from '../../components/ToolbarSearch'
import TableScroll from '../../components/TableScroll'
import ColumnFilterChips from '../../components/ColumnFilterChips'
import { useColumnFilters } from '../../hooks/useColumnFilters'
import api from '../../services/api'
import { useAuthStore } from '../../stores/authStore'
import { useSortPrefs } from '../../hooks/useSortPrefs'

type YsdColId =
  | 'llave_sap' | 'ship_to_raw' | 'ship_to_nombre' | 'sold_to_raw' | 'sold_to_nombre'
  | 'material_raw' | 'material_texto' | 'zc56' | 'canal_distribucion' | 'moneda'

type YsdSortKey = YsdColId

const COLS: { id: YsdColId; label: string; align?: 'left' | 'right' }[] = [
  { id: 'llave_sap',           label: 'llave' },
  { id: 'ship_to_raw',         label: 'Ship-to' },
  { id: 'ship_to_nombre',      label: 'Ship-to Name' },
  { id: 'sold_to_raw',         label: 'Sold-to' },
  { id: 'sold_to_nombre',      label: 'Sold-to Name' },
  { id: 'material_raw',        label: 'Material' },
  { id: 'material_texto',      label: 'Material Text' },
  { id: 'zc56',                label: 'ZC56', align: 'right' },
  { id: 'canal_distribucion',  label: 'Distribution Channel' },
  { id: 'moneda',              label: 'Currency' },
]

const DEFAULT_VISIBLE: YsdColId[] = COLS.map(c => c.id)

function useColumnPrefs(userId: number | undefined) {
  const key = userId ? `ysd549_cols_${userId}` : null

  const [visible, setVisible] = useState<YsdColId[]>(() => {
    if (!key) return DEFAULT_VISIBLE
    try {
      const saved = localStorage.getItem(key)
      if (saved) {
        const parsed = JSON.parse(saved) as YsdColId[]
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
        const parsed = JSON.parse(saved) as YsdColId[]
        const valid = parsed.filter(id => COLS.some(c => c.id === id))
        if (valid.length > 0) setVisible(valid)
      }
    } catch { /* ignore */ }
  }, [key])

  const toggle = (id: YsdColId) => {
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
  llave_sap: string
  ship_to_raw: string | null
  ship_to_nombre: string | null
  sold_to_raw: string | null
  sold_to_nombre: string | null
  material_raw: string | null
  material_texto: string | null
  zc56: number | null
  canal_distribucion: string | null
  moneda: string | null
  fecha_carga: string | null
}

interface YsdResponse {
  registros: Registro[]
  total: number
  paginas: number
  pagina: number
  limit: number
}

const PAGE_SIZE = 50

const FILTERABLE_COLS: YsdColId[] = COLS.map(c => c.id)
const YSD_COL_LABELS = Object.fromEntries(COLS.map(c => [c.id, c.label])) as Record<YsdColId, string>

function getYsdColValues(r: Registro, col: YsdColId): string[] {
  const v = (s: string | null | undefined) => (s ? [s] : [])
  switch (col) {
    case 'llave_sap': return v(r.llave_sap)
    case 'ship_to_raw': return v(r.ship_to_raw)
    case 'ship_to_nombre': return v(r.ship_to_nombre)
    case 'sold_to_raw': return v(r.sold_to_raw)
    case 'sold_to_nombre': return v(r.sold_to_nombre)
    case 'material_raw': return v(r.material_raw)
    case 'material_texto': return v(r.material_texto)
    case 'zc56': return r.zc56 != null ? [String(r.zc56)] : []
    case 'canal_distribucion': return v(r.canal_distribucion)
    case 'moneda': return v(r.moneda)
  }
}

const fmt = (v: number | null) =>
  v == null ? '—' : v.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 6 })

function SortIcon({ col, sortKey, sortDir }: { col: YsdSortKey; sortKey: YsdSortKey | null; sortDir: 'asc' | 'desc' }) {
  if (sortKey !== col) return <ChevronsUpDown size={11} className="ml-1 inline opacity-25" />
  return sortDir === 'asc'
    ? <ChevronUp size={11} className="ml-1 inline" style={{ color: 'var(--c-accent)' }} />
    : <ChevronDown size={11} className="ml-1 inline" style={{ color: 'var(--c-accent)' }} />
}

function cellValue(r: Registro, id: YsdColId) {
  switch (id) {
    case 'llave_sap':
      return (
        <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded"
          style={{ background: 'rgba(0,174,142,0.08)', color: 'var(--c-accent)' }}>
          {r.llave_sap}
        </span>
      )
    case 'ship_to_raw':
      return <span className="text-[11px] font-mono" style={{ color: 'var(--c-text-2)' }}>{r.ship_to_raw || '—'}</span>
    case 'ship_to_nombre':
      return (
        <span className="text-xs block" style={{ color: 'var(--c-text-1)', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.ship_to_nombre || undefined}>
          {r.ship_to_nombre || '—'}
        </span>
      )
    case 'sold_to_raw':
      return <span className="text-[11px] font-mono" style={{ color: 'var(--c-text-2)' }}>{r.sold_to_raw || '—'}</span>
    case 'sold_to_nombre':
      return (
        <span className="text-xs block" style={{ color: 'var(--c-text-1)', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.sold_to_nombre || undefined}>
          {r.sold_to_nombre || '—'}
        </span>
      )
    case 'material_raw':
      return <span className="text-[11px] font-mono font-semibold" style={{ color: 'var(--c-accent)' }}>{r.material_raw || '—'}</span>
    case 'material_texto':
      return (
        <span className="text-xs block" style={{ color: 'var(--c-text-1)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.material_texto || undefined}>
          {r.material_texto || '—'}
        </span>
      )
    case 'zc56':
      return <span className="text-xs font-mono font-semibold" style={{ color: 'var(--c-text-1)' }}>{fmt(r.zc56)}</span>
    case 'canal_distribucion':
      return <span className="text-[11px]" style={{ color: 'var(--c-text-2)' }}>{r.canal_distribucion || '—'}</span>
    case 'moneda':
      return <span className="text-[11px] font-semibold" style={{ color: 'var(--c-text-2)' }}>{r.moneda || '—'}</span>
  }
}

export function PreciosReferenciaPanel({
  embedded = false,
  toolbarExtra,
  reloadToken = 0,
}: {
  embedded?: boolean
  toolbarExtra?: React.ReactNode
  reloadToken?: number
}) {
  const { usuario } = useAuthStore()
  const [busqueda, setBusqueda] = useState('')
  const { sortKey, sortDir, handleSort } = useSortPrefs<YsdSortKey>('ysd549', 'material_texto', 'asc')
  const { visible: visibleCols, toggle: toggleCol } = useColumnPrefs(usuario?.id)

  const [data, setData] = useState<YsdResponse | null>(null)
  const [loading, setLoading] = useState(true)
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
    try {
      const res = await api.get('/archivos/ysd549', {
        params: {
          page,
          limit: PAGE_SIZE,
          q: q || undefined,
          sort_by: sortKey || undefined,
          sort_dir: sortDir,
        },
      })
      setData(res.data)
    } catch { /* silenciado */ }
    finally { setLoading(false) }
  }

  useEffect(() => { cargar(1) }, [])

  useEffect(() => {
    if (reloadToken > 0) {
      setPagina(1)
      cargar(1, busqueda)
    }
  }, [reloadToken])

  useEffect(() => {
    if (isFirst.current) { isFirst.current = false; return }
    const t = setTimeout(() => {
      setPagina(1)
      cargar(1, busqueda)
    }, 350)
    return () => clearTimeout(t)
  }, [busqueda, sortKey, sortDir])

  const handlePagina = (p: number) => {
    setPagina(p)
    cargar(p)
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
  } = useColumnFilters<YsdColId, Registro>({
    filterableCols: FILTERABLE_COLS,
    data: rawRegistros,
    getValues: getYsdColValues,
    colLabels: YSD_COL_LABELS,
  })

  const registros = useMemo(() => filterRows(rawRegistros), [rawRegistros, filterRows, colFiltersActivos])
  const activeCols = COLS.filter(c => visibleCols.includes(c.id))
  const colCount = activeCols.length || 1
  const minWidth = Math.max(640, colCount * 120)

  const thStyle: React.CSSProperties = {
    fontFamily: 'Assistant, sans-serif', color: 'var(--c-text-3)',
    background: 'var(--c-surface-2)', borderBottom: '1px solid var(--c-border)',
    textAlign: 'left', padding: '10px 12px', fontSize: 11, fontWeight: 700,
    textTransform: 'uppercase', letterSpacing: '0.07em', whiteSpace: 'nowrap',
    cursor: 'pointer', userSelect: 'none',
  }

  const colPicker = (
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
            zIndex: 9999, minWidth: 200, maxHeight: 360, overflowY: 'auto',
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

  const headerBar = !embedded ? (
    <div className="flex flex-wrap items-center gap-3 px-5 py-2.5">
      <div className="flex-shrink-0 min-w-[120px]">
        <p className="text-[15px] font-bold leading-tight"
          style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}>
          Precios de referencia
        </p>
        <p className="text-[11px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
          {loading
            ? 'Cargando…'
            : `${data?.total ?? 0} precios de referencia · Pág. ${data?.pagina ?? 1} de ${data?.paginas ?? 1}`}
        </p>
      </div>
      <div className="flex-1" />
      <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
        <div className="w-px h-5 mx-0.5" style={{ background: 'var(--c-border)' }} />
        <ThemeToggle />
      </div>
    </div>
  ) : null

  const tableToolbar = (
    <div className="px-3 py-2.5 flex flex-wrap items-center gap-2" style={{ borderBottom: '1px solid var(--c-border)' }}>
      <div className="flex-1 min-w-[180px]">
        <ToolbarSearch
          value={busqueda}
          onChange={setBusqueda}
          placeholder="Buscar llave, material, ship-to…"
        />
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">
        {toolbarExtra}
        {colPicker}
      </div>
    </div>
  )

  const content = (
    <div className="flex flex-col gap-4">
      {colFilterPanel}
      <div className="rounded-xl overflow-hidden" style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}>
        {tableToolbar}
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
                  <td colSpan={colCount} className="px-4 py-12 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <BookOpen size={28} style={{ color: 'var(--c-border)' }} />
                      <p className="text-sm" style={{ color: 'var(--c-text-3)' }}>
                        No hay precios de referencia. Sube un archivo YSD549 en Archivos SAP.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : registros.map(r => (
                <tr key={r.id} style={{ borderBottom: '1px solid var(--c-row-border)' }}>
                  {activeCols.map(col => (
                    <td
                      key={col.id}
                      className="px-3 py-2.5"
                      style={{ textAlign: col.align ?? 'left' }}
                    >
                      {cellValue(r, col.id)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>

        {(data?.paginas ?? 1) > 1 && (
          <div className="px-4 py-3 flex items-center justify-between" style={{ borderTop: '1px solid var(--c-border)' }}>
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
                )}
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
  )

  if (embedded) return content

  return (
    <Layout hideNavbar toolbar={headerBar}>
      {content}
    </Layout>
  )
}

export default function TablaPreciosReferencia() {
  return <PreciosReferenciaPanel />
}
