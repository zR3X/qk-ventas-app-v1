import { useEffect, useMemo, useState } from 'react'
import { Package, ChevronUp, ChevronDown, ChevronsUpDown, ChevronLeft, ChevronRight, X } from 'lucide-react'
import Layout from '../../components/Layout'
import ThemeToggle from '../../components/ThemeToggle'
import ToolbarSearch from '../../components/ToolbarSearch'
import { useColumnFilters } from '../../hooks/useColumnFilters'
import api from '../../services/api'
import { useSortPrefs } from '../../hooks/useSortPrefs'

type MatSortKey = 'codigo' | 'nombre'
type MatColFilterId = 'codigo' | 'nombre'

const FILTERABLE_COLS: MatColFilterId[] = ['codigo', 'nombre']
const COL_LABELS: Record<MatColFilterId, string> = { codigo: 'Código SAP', nombre: 'Nombre' }

const PAGE_SIZE = 50

interface Material { id: number; nombre: string; codigo: string }

function SortIcon({ col, sortKey, sortDir }: { col: MatSortKey; sortKey: MatSortKey | null; sortDir: 'asc' | 'desc' }) {
  if (sortKey !== col) return <ChevronsUpDown size={11} className="ml-1 inline opacity-25" />
  return sortDir === 'asc'
    ? <ChevronUp size={11} className="ml-1 inline" style={{ color: 'var(--c-accent)' }} />
    : <ChevronDown size={11} className="ml-1 inline" style={{ color: 'var(--c-accent)' }} />
}

function getColFilterValues(m: Material, col: MatColFilterId): string[] {
  if (col === 'codigo') return m.codigo ? [m.codigo] : []
  return m.nombre ? [m.nombre] : []
}

export default function Materiales() {
  const [materiales, setMateriales] = useState<Material[]>([])
  const [loading, setLoading]       = useState(true)
  const [pagina, setPagina]         = useState(1)
  const [busqueda, setBusqueda]     = useState('')
  const { sortKey, sortDir, handleSort } = useSortPrefs<MatSortKey>('materiales', 'codigo', 'asc')

  const {
    colFilterPanel,
    renderFilterHeader,
    filterRows,
    colFiltersActivos,
    clearAllColFilters,
    clearColFilter,
    selectedValuesForCol,
    colFilterLabels,
  } = useColumnFilters<MatColFilterId, Material>({
    filterableCols: FILTERABLE_COLS,
    data: materiales,
    getValues: getColFilterValues,
    colLabels: COL_LABELS,
  })

  useEffect(() => { setPagina(1) }, [busqueda, sortKey, sortDir, colFiltersActivos])

  useEffect(() => {
    api.get('/catalogos/materiales')
      .then(res => setMateriales(res.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const filtrados = useMemo(() => {
    let data = filterRows(materiales)
    if (busqueda.trim()) {
      const q = busqueda.toLowerCase()
      data = data.filter(m =>
        m.nombre.toLowerCase().includes(q) || m.codigo.toLowerCase().includes(q),
      )
    }
    if (sortKey) {
      data = [...data].sort((a, b) =>
        sortDir === 'asc'
          ? String(a[sortKey]).localeCompare(String(b[sortKey]))
          : String(b[sortKey]).localeCompare(String(a[sortKey])),
      )
    }
    return data
  }, [materiales, busqueda, sortKey, sortDir, filterRows, colFiltersActivos])

  const paginas  = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE))
  const paginaActual = Math.min(pagina, paginas)
  const paginated = filtrados.slice((paginaActual - 1) * PAGE_SIZE, paginaActual * PAGE_SIZE)

  const handlePagina = (p: number) => {
    setPagina(p)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const thStyle: React.CSSProperties = {
    fontFamily: 'Assistant, sans-serif', color: 'var(--c-text-3)',
    background: 'var(--c-surface-2)',
    borderBottom: '1px solid var(--c-border)', textAlign: 'left',
    padding: '10px 16px', fontSize: 11, fontWeight: 700,
    textTransform: 'uppercase', letterSpacing: '0.08em',
    cursor: 'pointer', userSelect: 'none',
  }

  const pageToolbar = (
    <div className="flex flex-wrap items-center gap-3 px-5 py-2.5">
      <div className="flex-shrink-0 min-w-[120px]">
        <p className="text-[15px] font-bold leading-tight"
          style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}>
          Materiales
        </p>
        <p className="text-[11px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
          {loading
            ? 'Cargando…'
            : filtrados.length === materiales.length
              ? `${materiales.length} materiales`
              : `${filtrados.length} de ${materiales.length}`}
          {!loading && paginas > 1 && ` · Pág. ${paginaActual} de ${paginas}`}
        </p>
      </div>
      <div className="flex-1" />
      <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
        <div className="w-px h-5 mx-0.5" style={{ background: 'var(--c-border)' }} />
        <ThemeToggle />
      </div>
    </div>
  )

  return (
    <Layout hideNavbar toolbar={pageToolbar}>
      {colFilterPanel}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <p className="text-sm" style={{ color: 'var(--c-text-3)' }}>Cargando…</p>
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden" style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}>

          <div className="px-3 py-2.5" style={{ borderBottom: '1px solid var(--c-border)' }}>
            <ToolbarSearch
              value={busqueda}
              onChange={setBusqueda}
              placeholder="Buscar por código o nombre…"
            />
          </div>

          {colFiltersActivos > 0 && (
            <div className="px-3 py-2 flex flex-wrap items-center gap-1.5" style={{ borderBottom: '1px solid var(--c-border)' }}>
              {FILTERABLE_COLS.map(col => {
                const vals = selectedValuesForCol(col)
                if (vals.length === 0) return null
                return vals.map(value => (
                  <button
                    key={`${col}-${value}`}
                    type="button"
                    onClick={() => clearColFilter(col)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-lg"
                    style={{ background: 'rgba(0,174,142,0.1)', color: 'var(--c-accent)', border: '1px solid rgba(0,174,142,0.25)', cursor: 'pointer' }}
                  >
                    <span className="opacity-70">{colFilterLabels[col]}:</span> {value}
                    <X size={10} />
                  </button>
                ))
              })}
              <button type="button" onClick={clearAllColFilters} className="text-[11px] font-semibold ml-1"
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-text-3)' }}>
                Limpiar todo
              </button>
            </div>
          )}

          <table className="w-full text-sm" style={{ tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: 180 }} />
              <col />
            </colgroup>
            <thead>
              <tr>
                {renderFilterHeader('codigo', 'Código SAP', {
                  thStyle,
                  sortButton: (
                    <button type="button" onClick={() => handleSort('codigo')}
                      className="inline-flex items-center"
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: 0, font: 'inherit' }}>
                      Código SAP <SortIcon col="codigo" sortKey={sortKey} sortDir={sortDir} />
                    </button>
                  ),
                })}
                {renderFilterHeader('nombre', 'Nombre', {
                  thStyle,
                  sortButton: (
                    <button type="button" onClick={() => handleSort('nombre')}
                      className="inline-flex items-center"
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: 0, font: 'inherit' }}>
                      Nombre <SortIcon col="nombre" sortKey={sortKey} sortDir={sortDir} />
                    </button>
                  ),
                })}
              </tr>
            </thead>
            <tbody>
              {filtrados.length === 0 ? (
                <tr>
                  <td colSpan={2} className="px-4 py-12 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <Package size={28} style={{ color: 'var(--c-border)' }} />
                      <p className="text-sm" style={{ color: 'var(--c-text-3)' }}>No se encontraron materiales</p>
                    </div>
                  </td>
                </tr>
              ) : paginated.map(m => (
                <tr key={m.id} className="transition-colors" style={{ borderBottom: '1px solid var(--c-row-border)' }}>
                  <td className="px-4 py-3">
                    <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-lg"
                      style={{ background: 'rgba(0,174,142,0.08)', color: 'var(--c-accent)', border: '1px solid rgba(0,174,142,0.15)' }}>
                      {m.codigo}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium" style={{ color: 'var(--c-text-1)' }}>{m.nombre}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {paginas > 1 && (
            <div className="px-4 py-3 flex items-center justify-between"
              style={{ borderTop: '1px solid var(--c-border)' }}>
              <span className="text-[12px]" style={{ color: 'var(--c-text-3)' }}>
                {((paginaActual - 1) * PAGE_SIZE) + 1}–{Math.min(paginaActual * PAGE_SIZE, filtrados.length)} de {filtrados.length}
              </span>
              <div className="flex items-center gap-1">
                <button onClick={() => handlePagina(paginaActual - 1)} disabled={paginaActual <= 1}
                  className="flex items-center justify-center w-8 h-8 rounded-lg transition-colors disabled:opacity-30"
                  style={{ border: '1px solid var(--c-border)', background: 'var(--c-surface)', cursor: paginaActual <= 1 ? 'not-allowed' : 'pointer', color: 'var(--c-text-2)' }}>
                  <ChevronLeft size={14} />
                </button>

                {Array.from({ length: paginas }, (_, i) => i + 1)
                  .filter(p => p === 1 || p === paginas || Math.abs(p - paginaActual) <= 2)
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
                          background: paginaActual === p ? 'var(--c-accent)' : 'var(--c-surface)',
                          color: paginaActual === p ? '#fff' : 'var(--c-text-2)',
                          border: `1px solid ${paginaActual === p ? 'var(--c-accent)' : 'var(--c-border)'}`,
                          cursor: 'pointer',
                        }}>
                        {p}
                      </button>
                    )
                  )
                }

                <button onClick={() => handlePagina(paginaActual + 1)} disabled={paginaActual >= paginas}
                  className="flex items-center justify-center w-8 h-8 rounded-lg transition-colors disabled:opacity-30"
                  style={{ border: '1px solid var(--c-border)', background: 'var(--c-surface)', cursor: paginaActual >= paginas ? 'not-allowed' : 'pointer', color: 'var(--c-text-2)' }}>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </Layout>
  )
}
