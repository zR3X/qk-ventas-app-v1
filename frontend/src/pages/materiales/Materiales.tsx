import { useEffect, useState, useMemo } from 'react'
import { Package, ChevronUp, ChevronDown, ChevronsUpDown, ChevronLeft, ChevronRight } from 'lucide-react'
import Layout from '../../components/Layout'
import api from '../../services/api'
import { useSearchStore } from '../../stores/searchStore'
import { useSortPrefs } from '../../hooks/useSortPrefs'

type MatSortKey = 'codigo' | 'nombre'

const PAGE_SIZE = 50

interface Material { id: number; nombre: string; codigo: string }

function SortIcon({ col, sortKey, sortDir }: { col: MatSortKey; sortKey: MatSortKey | null; sortDir: 'asc' | 'desc' }) {
  if (sortKey !== col) return <ChevronsUpDown size={11} className="ml-1 inline opacity-25" />
  return sortDir === 'asc'
    ? <ChevronUp size={11} className="ml-1 inline" style={{ color: 'var(--c-accent)' }} />
    : <ChevronDown size={11} className="ml-1 inline" style={{ color: 'var(--c-accent)' }} />
}

export default function Materiales() {
  const [materiales, setMateriales] = useState<Material[]>([])
  const [loading, setLoading]       = useState(true)
  const [pagina, setPagina]         = useState(1)
  const busqueda = useSearchStore(s => s.query)
  const { sortKey, sortDir, handleSort } = useSortPrefs<MatSortKey>('materiales', 'codigo', 'asc')

  // Reset to page 1 when search or sort changes
  useEffect(() => { setPagina(1) }, [busqueda, sortKey, sortDir])

  useEffect(() => {
    api.get('/catalogos/materiales')
      .then(res => setMateriales(res.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const filtrados = useMemo(() => {
    let data = materiales.filter(m =>
      m.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
      m.codigo.toLowerCase().includes(busqueda.toLowerCase())
    )
    if (sortKey) {
      data = [...data].sort((a, b) =>
        sortDir === 'asc'
          ? String(a[sortKey]).localeCompare(String(b[sortKey]))
          : String(b[sortKey]).localeCompare(String(a[sortKey]))
      )
    }
    return data
  }, [materiales, busqueda, sortKey, sortDir])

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

  return (
    <Layout>
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <p className="text-sm" style={{ color: 'var(--c-text-3)' }}>Cargando…</p>
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden" style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}>

          {/* Toolbar */}
          <div className="px-4 py-2.5 flex items-center justify-between" style={{ borderBottom: '1px solid var(--c-border)' }}>
            <span className="text-xs" style={{ color: 'var(--c-text-3)' }}>
              {filtrados.length === materiales.length
                ? `${materiales.length} materiales`
                : `${filtrados.length} de ${materiales.length}`}
              {paginas > 1 && ` · Pág. ${paginaActual} de ${paginas}`}
            </span>
          </div>

          <table className="w-full text-sm" style={{ tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: 180 }} />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th style={thStyle} onClick={() => handleSort('codigo')}>
                  Código SAP <SortIcon col="codigo" sortKey={sortKey} sortDir={sortDir} />
                </th>
                <th style={thStyle} onClick={() => handleSort('nombre')}>
                  Nombre <SortIcon col="nombre" sortKey={sortKey} sortDir={sortDir} />
                </th>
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
                      style={{ background: 'rgba(79,70,229,0.08)', color: 'var(--c-accent)', border: '1px solid rgba(79,70,229,0.15)' }}>
                      {m.codigo}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium" style={{ color: 'var(--c-text-1)' }}>{m.nombre}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Pagination */}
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
