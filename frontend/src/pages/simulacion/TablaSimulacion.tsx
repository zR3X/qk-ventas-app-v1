import { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { Minus, BarChart2, ArrowUp, ArrowDown, ChevronLeft, ChevronRight, ChevronUp, ChevronDown as ChevronDownIcon, ChevronsUpDown, X } from 'lucide-react'
import Layout from '../../components/Layout'
import api from '../../services/api'
import { useSimulacionFilterStore } from '../../stores/simulacionFilterStore'
import { useSortPrefs } from '../../hooks/useSortPrefs'

type SimSortKey = 'material_raw' | 'material_descripcion' | 'planta_raw' | 'total_stock' | 'costo_variable_esperado' | 'costo_total_esperado' | 'variacion_pct'

function SortIcon({ col, sortKey, sortDir }: { col: SimSortKey; sortKey: SimSortKey | null; sortDir: 'asc' | 'desc' }) {
  if (sortKey !== col) return <ChevronsUpDown size={11} className="ml-1 inline opacity-25" />
  return sortDir === 'asc'
    ? <ChevronUp size={11} className="ml-1 inline" style={{ color: 'var(--c-accent)' }} />
    : <ChevronDownIcon size={11} className="ml-1 inline" style={{ color: 'var(--c-accent)' }} />
}

interface Registro {
  id: number; llave_sap: string; material_raw: string | null
  material_descripcion: string | null; planta_raw: string | null
  periodo: string | null; total_stock: number | null
  costo_variable_esperado: number | null; costo_total_esperado: number | null
  fecha_carga: string | null; anterior_periodo: string | null
  anterior_costo_variable: number | null; variacion_pct: number | null
  tendencia: 'sube' | 'baja' | 'igual' | null
}

interface SimResponse {
  periodos: string[]; periodo_activo: string | null; anterior_periodo: string | null
  registros: Registro[]; total: number; paginas: number; pagina: number; limit: number
}

const PAGE_SIZE = 50

const fmt = (v: number | null) =>
  v == null ? '—' : `$${v.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const fmtNum = (v: number | null) =>
  v == null ? '—' : v.toLocaleString('es-MX', { maximumFractionDigits: 0 })
const fmtFecha = (iso: string | null) =>
  !iso ? '—' : new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(iso))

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

function StatCard({ label, value, sub, color }: { label: string; value: number; sub?: string; color: string }) {
  return (
    <div className="flex-1 rounded-xl p-4 flex flex-col gap-1"
      style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}>
      <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--c-text-3)' }}>{label}</p>
      <p className="text-2xl font-bold" style={{ color, fontFamily: 'Red Hat Display, sans-serif' }}>{value}</p>
      {sub && <p className="text-[11px]" style={{ color: 'var(--c-text-3)' }}>{sub}</p>}
    </div>
  )
}

export default function TablaSimulacion() {
  const { chips, setOptions } = useSimulacionFilterStore()
  const { sortKey, sortDir, handleSort, clearSort } = useSortPrefs<SimSortKey>('simulacion', 'material_descripcion', 'asc')

  const [data,       setData]       = useState<SimResponse | null>(null)
  const [stats,      setStats]      = useState({ suben: 0, bajan: 0, iguales: 0, sinDatos: 0, total: 0 })
  const [loading,    setLoading]    = useState(true)
  const [periodoSel, setPeriodoSel] = useState('')
  const [pagina,     setPagina]     = useState(1)

  // ── Build API params from chips ────────────────────────────────────────────
  const chipsToParams = useCallback((chips: { field: string; value: string }[]) => {
    const params: Record<string, string | number> = {}
    for (const chip of chips) {
      switch (chip.field) {
        case 'planta':         params.planta           = chip.value; break
        case 'tendencia':      params.tendencia        = chip.value; break
        case 'materialCodigo': params.material_codigo  = chip.value; break
        case 'materialNombre': params.material_nombre  = chip.value; break
        case 'costoMin':       params.costo_min        = parseFloat(chip.value); break
        case 'costoMax':       params.costo_max        = parseFloat(chip.value); break
      }
    }
    return params
  }, [])

  // ── Fetch stats ────────────────────────────────────────────────────────────
  const cargarStats = useCallback(async (periodo: string) => {
    try {
      const [s, b, i, n] = await Promise.all([
        api.get('/simulacion/', { params: { periodo, tendencia: 'sube',      limit: 1, page: 1 } }),
        api.get('/simulacion/', { params: { periodo, tendencia: 'baja',      limit: 1, page: 1 } }),
        api.get('/simulacion/', { params: { periodo, tendencia: 'igual',     limit: 1, page: 1 } }),
        api.get('/simulacion/', { params: { periodo, tendencia: 'sin_datos', limit: 1, page: 1 } }),
      ])
      setStats({
        suben:    s.data.total,
        bajan:    b.data.total,
        iguales:  i.data.total,
        sinDatos: n.data.total,
        total:    s.data.total + b.data.total + i.data.total + n.data.total,
      })
    } catch { /* silenciado */ }
  }, [])

  // ── Fetch page ─────────────────────────────────────────────────────────────
  const cargar = useCallback(async (opts: {
    periodo?: string; page?: number; chips?: { field: string; value: string }[]
    sortKey?: SimSortKey | null; sortDir?: 'asc' | 'desc'
  }) => {
    setLoading(true)
    try {
      const filterParams = chipsToParams(opts.chips ?? chips)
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

      const periodo = res.data.periodo_activo
      if (periodo) {
        // Populate planta options once per period
        if (!opts.periodo || opts.periodo !== periodoSel) {
          const pRes = await api.get('/simulacion/', { params: { periodo, limit: 1000, page: 1 } })
          const plants = [...new Set(
            (pRes.data.registros as Registro[]).map(r => r.planta_raw).filter(Boolean)
          )].sort() as string[]
          setOptions('planta', plants)
        }
        if (!opts.periodo) setPeriodoSel(periodo)
        cargarStats(periodo)
      }
    } catch { /* silenciado */ }
    finally { setLoading(false) }
  }, [periodoSel, cargarStats, chips, chipsToParams, setOptions])

  useEffect(() => { cargar({}) }, [])

  // Debounce: re-fetch 400ms after chips or sort change
  const isFirstRender = useRef(true)
  useEffect(() => {
    if (isFirstRender.current) { isFirstRender.current = false; return }
    const timer = setTimeout(() => {
      setPagina(1)
      cargar({ periodo: periodoSel, page: 1, chips, sortKey, sortDir })
    }, 400)
    return () => clearTimeout(timer)
  }, [chips, sortKey, sortDir])

  const handlePeriodo = (p: string) => {
    setPeriodoSel(p); setPagina(1)
    useSimulacionFilterStore.getState().clearAll()
    cargar({ periodo: p, page: 1, chips: [] })
  }
  const handlePagina = (p: number) => {
    setPagina(p)
    cargar({ periodo: periodoSel, page: p, chips })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const registros = data?.registros ?? []
  const filtrosActivos = chips.length

  const thStyle: React.CSSProperties = {
    fontFamily: 'Assistant, sans-serif', color: 'var(--c-text-3)',
    background: 'var(--c-surface-2)', borderBottom: '1px solid var(--c-border)',
    textAlign: 'left', padding: '10px 14px', fontSize: 11, fontWeight: 700,
    textTransform: 'uppercase', letterSpacing: '0.07em', whiteSpace: 'nowrap',
  }

  const navbarActions = (
    <div className="flex items-center gap-2">
      {(data?.periodos ?? []).length > 0 && (
        <>
          <span className="text-xs" style={{ color: 'var(--c-text-3)' }}>Periodo:</span>
          <select value={periodoSel} onChange={e => handlePeriodo(e.target.value)}
            style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', color: 'var(--c-text-1)', borderRadius: 8, fontSize: 13, padding: '6px 10px', outline: 'none', cursor: 'pointer' }}>
            {(data?.periodos ?? []).map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </>
      )}
    </div>
  )

  if (!loading && (!data || (stats.total === 0 && !filtrosActivos))) {
    const isEmpty = !data || (data.registros.length === 0 && !filtrosActivos)
    if (isEmpty) return (
      <Layout actions={navbarActions}>
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center"
            style={{ background: 'rgba(79,70,229,0.06)', border: '1px solid var(--c-border)' }}>
            <BarChart2 size={22} style={{ color: 'var(--c-text-3)' }} />
          </div>
          <div className="text-center">
            <p className="text-sm font-semibold mb-1" style={{ color: 'var(--c-text-1)' }}>Sin datos de simulación</p>
            <p className="text-xs" style={{ color: 'var(--c-text-3)' }}>Sube un archivo en Archivos SAP para ver los costos</p>
          </div>
        </div>
      </Layout>
    )
  }

  return (
    <Layout actions={navbarActions}>
      <div className="flex flex-col gap-4">

        {/* Stats */}
        <div className="flex gap-3">
          <StatCard label="Total materiales" value={stats.total}    color="var(--c-text-1)" />
          <StatCard label="Precio subió"     value={stats.suben}   sub={stats.suben > 0 ? 'vs periodo anterior' : undefined} color="#ef4444" />
          <StatCard label="Precio bajó"      value={stats.bajan}   sub={stats.bajan > 0 ? 'vs periodo anterior' : undefined} color="#22c55e" />
          <StatCard label="Sin cambio"       value={stats.iguales} color="var(--c-text-3)" />
          <StatCard label="Sin comparativa"  value={stats.sinDatos} sub="primer periodo" color="var(--c-text-3)" />
        </div>

        {/* Table */}
        <div className="rounded-xl overflow-hidden"
          style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}>

          <div className="px-4 py-2.5 flex items-center justify-between"
            style={{ borderBottom: '1px solid var(--c-border)' }}>
            <span className="text-xs" style={{ color: 'var(--c-text-3)' }}>
              {loading ? 'Cargando…' : `${data?.total ?? 0} registros · ${periodoSel} · Pág. ${pagina} de ${data?.paginas ?? 1}`}
            </span>
            <div className="flex items-center gap-3">
              {data?.anterior_periodo && (
                <span className="text-[11px]" style={{ color: 'var(--c-text-3)' }}>
                  Comparando con <span style={{ color: 'var(--c-text-2)', fontWeight: 600 }}>{data.anterior_periodo}</span>
                </span>
              )}
              {sortKey && (
                <button onClick={() => { clearSort(); cargar({ periodo: periodoSel, page: 1, chips, sortKey: null }) }}
                  className="flex items-center gap-1 text-[11px] transition-colors"
                  style={{ color: 'var(--c-text-3)', background: 'none', border: 'none', cursor: 'pointer' }}
                  onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-1)'}
                  onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-3)'}>
                  <X size={10} /> Quitar orden
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm" style={{ tableLayout: 'fixed' }}>
              <colgroup>
                <col style={{ width: 120 }} /><col style={{ width: '30%' }} />
                <col style={{ width: 80 }} /><col style={{ width: 110 }} />
                <col style={{ width: 120 }} /><col style={{ width: 120 }} />
                <col style={{ width: 110 }} /><col style={{ width: 100 }} />
              </colgroup>
              <thead>
                <tr>
                  <th style={{ ...thStyle, cursor: 'pointer' }} onClick={() => handleSort('material_raw')}>
                    Código SAP <SortIcon col="material_raw" sortKey={sortKey} sortDir={sortDir} />
                  </th>
                  <th style={{ ...thStyle, cursor: 'pointer' }} onClick={() => handleSort('material_descripcion')}>
                    Material <SortIcon col="material_descripcion" sortKey={sortKey} sortDir={sortDir} />
                  </th>
                  <th style={{ ...thStyle, cursor: 'pointer' }} onClick={() => handleSort('planta_raw')}>
                    Planta <SortIcon col="planta_raw" sortKey={sortKey} sortDir={sortDir} />
                  </th>
                  <th style={{ ...thStyle, textAlign: 'right', cursor: 'pointer' }} onClick={() => handleSort('total_stock')}>
                    Stock total <SortIcon col="total_stock" sortKey={sortKey} sortDir={sortDir} />
                  </th>
                  <th style={{ ...thStyle, textAlign: 'right', cursor: 'pointer' }} onClick={() => handleSort('costo_variable_esperado')}>
                    Costo variable <SortIcon col="costo_variable_esperado" sortKey={sortKey} sortDir={sortDir} />
                  </th>
                  <th style={{ ...thStyle, textAlign: 'right', cursor: 'pointer' }} onClick={() => handleSort('costo_total_esperado')}>
                    Costo total <SortIcon col="costo_total_esperado" sortKey={sortKey} sortDir={sortDir} />
                  </th>
                  <th style={{ ...thStyle, textAlign: 'center', cursor: 'pointer' }} onClick={() => handleSort('variacion_pct')}>
                    Tendencia <SortIcon col="variacion_pct" sortKey={sortKey} sortDir={sortDir} />
                  </th>
                  <th style={thStyle}>Cargado</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-sm" style={{ color: 'var(--c-text-3)' }}>
                      Cargando…
                    </td>
                  </tr>
                ) : registros.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center" style={{ color: 'var(--c-text-3)' }}>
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
                      background: sube ? 'rgba(239,68,68,0.03)' : baja ? 'rgba(34,197,94,0.03)' : 'transparent',
                    }}>
                      <td className="px-4 py-3">
                        <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded"
                          style={{ background: 'rgba(79,70,229,0.08)', color: 'var(--c-accent)' }}>
                          {r.material_raw || '—'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium" style={{ color: 'var(--c-text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {r.material_descripcion || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded"
                          style={{ background: 'rgba(79,70,229,0.06)', color: 'var(--c-text-2)' }}>
                          {r.planta_raw || '—'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-right font-mono" style={{ color: 'var(--c-text-2)' }}>{fmtNum(r.total_stock)}</td>
                      <td className="px-4 py-3 text-right">
                        <span className="text-xs font-semibold"
                          style={{ color: sube ? '#ef4444' : baja ? '#22c55e' : 'var(--c-text-1)' }}>
                          {fmt(r.costo_variable_esperado)}
                        </span>
                        {r.anterior_costo_variable != null && (
                          <div className="text-[10px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
                            ant. {fmt(r.anterior_costo_variable)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-right font-semibold" style={{ color: 'var(--c-text-2)' }}>{fmt(r.costo_total_esperado)}</td>
                      <td className="px-4 py-3 text-center"><TendenciaChip row={r} /></td>
                      <td className="px-4 py-3 text-xs" style={{ color: 'var(--c-text-3)' }}>{fmtFecha(r.fecha_carga)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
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
