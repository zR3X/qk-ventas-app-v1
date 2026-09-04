import { useEffect, useMemo, useState, useRef } from 'react'
import {
  Layers, ChevronUp, ChevronDown, ChevronsUpDown, ChevronLeft, ChevronRight, Columns3,
  CheckCircle2, Trash2, Hash,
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

type BfColId =
  | 'sales_org' | 'partner_func' | 'customer' | 'customer_desc'
  | 'material_raw' | 'material_desc' | 'sbu' | 'business_field'
  | 'pod_rel' | 'mns_of_trans' | 'def_sales_ptr' | 'source_plant'
  | 'personnel_no' | 'name_of_emp' | 'rspo_flg' | 'del_flag'

type BfSortKey = BfColId

const COLS: { id: BfColId; label: string }[] = [
  { id: 'sales_org',       label: 'Sales Org.' },
  { id: 'partner_func',    label: 'Partner Function' },
  { id: 'customer',        label: 'Customer' },
  { id: 'customer_desc',   label: 'Description' },
  { id: 'material_raw',    label: 'Material' },
  { id: 'material_desc',   label: 'Material description' },
  { id: 'sbu',             label: 'SBU' },
  { id: 'business_field',  label: 'BF' },
  { id: 'pod_rel',         label: 'POD-Rel' },
  { id: 'mns_of_trans',    label: 'Mns. of Transport' },
  { id: 'def_sales_ptr',   label: 'Def. Sales Ptn' },
  { id: 'source_plant',    label: 'Source Plant' },
  { id: 'personnel_no',    label: 'Personnel No.' },
  { id: 'name_of_emp',     label: 'Name of employee' },
  { id: 'rspo_flg',        label: 'RSPO FLG' },
  { id: 'del_flag',        label: 'Del.' },
]

const DEFAULT_VISIBLE: BfColId[] = COLS.map(c => c.id)

function useColumnPrefs(userId: number | undefined) {
  const key = userId ? `ysd499_cols_${userId}` : null

  const [visible, setVisible] = useState<BfColId[]>(() => {
    if (!key) return DEFAULT_VISIBLE
    try {
      const saved = localStorage.getItem(key)
      if (saved) {
        const parsed = JSON.parse(saved) as BfColId[]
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
        const parsed = JSON.parse(saved) as BfColId[]
        const valid = parsed.filter(id => COLS.some(c => c.id === id))
        if (valid.length > 0) setVisible(valid)
      }
    } catch { /* ignore */ }
  }, [key])

  const toggle = (id: BfColId) => {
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
  sales_org: string | null
  partner_func: string | null
  customer: string | null
  customer_desc: string | null
  material_raw: string | null
  material_desc: string | null
  sbu: string | null
  business_field: string | null
  pod_rel: string | null
  mns_of_trans: string | null
  def_sales_ptr: string | null
  source_plant: string | null
  personnel_no: string | null
  name_of_emp: string | null
  rspo_flg: string | null
  del_flag: string | null
  fecha_carga: string | null
}

type EstadoFiltro = 'todos' | 'disponibles' | 'eliminados'

interface BfResponse {
  registros: Registro[]
  total: number
  filtrados: number
  disponibles: number
  eliminados: number
  paginas: number
  pagina: number
  limit: number
}

const PAGE_SIZE = 50

const FILTERABLE_COLS: BfColId[] = COLS.map(c => c.id)
const BF_COL_LABELS = Object.fromEntries(COLS.map(c => [c.id, c.label])) as Record<BfColId, string>

function getBfColValues(r: Registro, col: BfColId): string[] {
  const v = (s: string | null | undefined) => (s ? [s] : [])
  switch (col) {
    case 'sales_org': return v(r.sales_org)
    case 'partner_func': return v(r.partner_func)
    case 'customer': return v(r.customer)
    case 'customer_desc': return v(r.customer_desc)
    case 'material_raw': return v(r.material_raw)
    case 'material_desc': return v(r.material_desc)
    case 'sbu': return v(r.sbu)
    case 'business_field': return v(r.business_field)
    case 'pod_rel': return v(r.pod_rel)
    case 'mns_of_trans': return v(r.mns_of_trans)
    case 'def_sales_ptr': return v(r.def_sales_ptr)
    case 'source_plant': return v(r.source_plant)
    case 'personnel_no': return v(r.personnel_no)
    case 'name_of_emp': return v(r.name_of_emp)
    case 'rspo_flg': return v(r.rspo_flg)
    case 'del_flag': return [isDeleted(r.del_flag) ? 'Eliminado' : (r.del_flag || 'Activo')]
  }
}

function isDeleted(flag: string | null) {
  return (flag || '').trim().toLowerCase() === 'x'
}

function StatCard({
  label, value, sub, color, icon: Icon, active, onClick,
}: {
  label: string
  value: number
  sub?: string
  color: string
  icon: React.ComponentType<{ size?: number; color?: string }>
  active: boolean
  onClick: () => void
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
        cursor: 'pointer',
      }}
      onMouseEnter={e => {
        if (active) return
        ;(e.currentTarget as HTMLButtonElement).style.borderColor = color
        ;(e.currentTarget as HTMLButtonElement).style.background = `${color}08`
      }}
      onMouseLeave={e => {
        if (active) return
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
            {value.toLocaleString('es-MX')}
          </p>
          <p className="text-[11px] font-semibold truncate leading-none" style={{ color: 'var(--c-text-3)' }}>
            {label}
          </p>
          {sub && (
            <span
              className="text-[9px] font-bold uppercase tracking-wide truncate ml-auto flex-shrink-0"
              style={{ color: active ? color : 'var(--c-text-3)' }}
            >
              {sub}
            </span>
          )}
        </div>
      </div>
    </button>
  )
}

function SortIcon({ col, sortKey, sortDir }: { col: BfSortKey; sortKey: BfSortKey | null; sortDir: 'asc' | 'desc' }) {
  if (sortKey !== col) return <ChevronsUpDown size={11} className="ml-1 inline opacity-25" />
  return sortDir === 'asc'
    ? <ChevronUp size={11} className="ml-1 inline" style={{ color: 'var(--c-accent)' }} />
    : <ChevronDown size={11} className="ml-1 inline" style={{ color: 'var(--c-accent)' }} />
}

function cellText(v: string | null, mono = false, accent = false, maxW?: number) {
  if (!v) return <span style={{ color: 'var(--c-text-3)' }}>—</span>
  return (
    <span
      className={`text-[11px] ${mono ? 'font-mono' : ''} ${accent ? 'font-semibold' : ''}`}
      style={{
        color: accent ? 'var(--c-accent)' : 'var(--c-text-1)',
        maxWidth: maxW,
        display: maxW ? 'block' : undefined,
        overflow: maxW ? 'hidden' : undefined,
        textOverflow: maxW ? 'ellipsis' : undefined,
        whiteSpace: maxW ? 'nowrap' : undefined,
      }}
      title={maxW ? v : undefined}
    >
      {v}
    </span>
  )
}

function cellValue(r: Registro, id: BfColId) {
  switch (id) {
    case 'sales_org':      return cellText(r.sales_org, true)
    case 'partner_func':   return cellText(r.partner_func, true)
    case 'customer':       return cellText(r.customer, true, true)
    case 'customer_desc':  return cellText(r.customer_desc, false, false, 160)
    case 'material_raw':   return cellText(r.material_raw, true, true)
    case 'material_desc':  return cellText(r.material_desc, false, false, 180)
    case 'sbu':            return cellText(r.sbu)
    case 'business_field': return cellText(r.business_field, false, true)
    case 'pod_rel':        return cellText(r.pod_rel)
    case 'mns_of_trans':   return cellText(r.mns_of_trans)
    case 'def_sales_ptr':  return cellText(r.def_sales_ptr)
    case 'source_plant':   return cellText(r.source_plant, true)
    case 'personnel_no':   return cellText(r.personnel_no, true)
    case 'name_of_emp':    return cellText(r.name_of_emp, false, false, 140)
    case 'rspo_flg':       return cellText(r.rspo_flg)
    case 'del_flag':
      if (isDeleted(r.del_flag)) {
        return (
          <span
            className="inline-flex items-center justify-center min-w-[26px] px-2 py-0.5 rounded text-[11px] font-bold uppercase"
            style={{
              background: 'rgba(239,68,68,0.18)',
              color: '#dc2626',
              border: '1.5px solid #ef4444',
              boxShadow: '0 0 0 2px rgba(239,68,68,0.15)',
            }}
            title="Eliminado"
          >
            X
          </span>
        )
      }
      return cellText(r.del_flag)
  }
}

export function BusinessFieldPanel({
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
  const [estado, setEstado] = useState<EstadoFiltro>('todos')
  const { sortKey, sortDir, handleSort } = useSortPrefs<BfSortKey>('ysd499', 'customer_desc', 'asc')
  const { visible: visibleCols, toggle: toggleCol } = useColumnPrefs(usuario?.id)

  const [data, setData] = useState<BfResponse | null>(null)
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

  const cargar = async (page = 1, q = busqueda, est = estado) => {
    setLoading(true)
    try {
      const res = await api.get('/archivos/ysd499', {
        params: {
          page,
          limit: PAGE_SIZE,
          q: q || undefined,
          estado: est === 'todos' ? undefined : est,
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
      cargar(1, busqueda, estado)
    }
  }, [reloadToken])

  useEffect(() => {
    if (isFirst.current) { isFirst.current = false; return }
    const t = setTimeout(() => {
      setPagina(1)
      cargar(1, busqueda, estado)
    }, 350)
    return () => clearTimeout(t)
  }, [busqueda, sortKey, sortDir, estado])

  const handlePagina = (p: number) => {
    setPagina(p)
    cargar(p, busqueda, estado)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const toggleEstado = (next: EstadoFiltro) => {
    setEstado(prev => (prev === next ? 'todos' : next))
  }

  const filtrados = data?.filtrados ?? data?.total ?? 0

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
  } = useColumnFilters<BfColId, Registro>({
    filterableCols: FILTERABLE_COLS,
    data: rawRegistros,
    getValues: getBfColValues,
    colLabels: BF_COL_LABELS,
    labelFor: (col, value) => col === 'del_flag' ? value : value,
  })

  const registros = useMemo(() => filterRows(rawRegistros), [rawRegistros, filterRows, colFiltersActivos])
  const activeCols = COLS.filter(c => visibleCols.includes(c.id))
  const colCount = activeCols.length || 1
  const minWidth = Math.max(720, colCount * 110)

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
          Business Field
        </p>
        <p className="text-[11px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
          {loading
            ? 'Cargando…'
            : `${filtrados} mostrados · ${data?.total ?? 0} totales · Pág. ${data?.pagina ?? 1} de ${data?.paginas ?? 1}`}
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
          placeholder="Buscar cliente, material, BF, empleado…"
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
        <div className="grid grid-cols-3 gap-3 metrics-grid">
          <StatCard
            label="Disponibles"
            value={data?.disponibles ?? 0}
            sub={estado === 'disponibles' ? 'activo' : 'filtrar'}
            color="#22c55e"
            icon={CheckCircle2}
            active={estado === 'disponibles'}
            onClick={() => toggleEstado('disponibles')}
          />
          <StatCard
            label="Eliminados"
            value={data?.eliminados ?? 0}
            sub={estado === 'eliminados' ? 'activo' : 'filtrar'}
            color="#ef4444"
            icon={Trash2}
            active={estado === 'eliminados'}
            onClick={() => toggleEstado('eliminados')}
          />
          <StatCard
            label="Totales"
            value={data?.total ?? 0}
            sub={estado === 'todos' ? 'activo' : 'todos'}
            color="var(--c-accent)"
            icon={Hash}
            active={estado === 'todos'}
            onClick={() => setEstado('todos')}
          />
        </div>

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
                  thStyle,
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
                      <Layers size={28} style={{ color: 'var(--c-border)' }} />
                      <p className="text-sm" style={{ color: 'var(--c-text-3)' }}>
                        No hay datos de Business Field. Sube un archivo YSD499 en Archivos SAP.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : registros.map(r => {
                const eliminado = isDeleted(r.del_flag)
                return (
                <tr
                  key={r.id}
                  style={{
                    borderBottom: eliminado
                      ? '1px solid rgba(239,68,68,0.35)'
                      : '1px solid var(--c-row-border)',
                    background: eliminado ? 'rgba(239,68,68,0.09)' : undefined,
                    boxShadow: eliminado
                      ? 'inset 4px 0 0 #ef4444, inset -4px 0 0 #ef4444'
                      : undefined,
                  }}
                >
                  {activeCols.map(col => (
                    <td key={col.id} className="px-3 py-2.5">
                      {cellValue(r, col.id)}
                    </td>
                  ))}
                </tr>
                )
              })}
            </tbody>
          </table>
        </TableScroll>

        {(data?.paginas ?? 1) > 1 && (
          <div className="px-4 py-3 flex items-center justify-between" style={{ borderTop: '1px solid var(--c-border)' }}>
            <span className="text-[12px]" style={{ color: 'var(--c-text-3)' }}>
              {filtrados === 0 ? '0' : `${((pagina - 1) * PAGE_SIZE) + 1}–${Math.min(pagina * PAGE_SIZE, filtrados)}`} de {filtrados}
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

export default function TablaBusinessField() {
  return <BusinessFieldPanel />
}
