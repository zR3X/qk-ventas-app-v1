import { useEffect, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, TrendingUp, X, ChevronUp, ChevronDown, ChevronsUpDown, ArrowRight } from 'lucide-react'
import Layout from '../../components/Layout'
import api from '../../services/api'
import { useAuthStore } from '../../stores/authStore'
import { usePreciosFilterStore } from '../../stores/preciosFilterStore'
import { useSortPrefs } from '../../hooks/useSortPrefs'

interface Registro {
  id: number; cliente: string; punto_entrega: string; material: string; material_codigo: string
  planta: string; vendedor: string; moneda_base: string; precio_base: string
  precio_exworks_mxn: string; precio_exworks_usd: string; costo_variable: string | null
  utilidad_actual: string | null; porcentaje_ganancia: string | null; ganancia_minima_pct: string | null
  status: string; periodo_inicio: string | null; periodo_fin: string | null
}

type SortKey = 'cliente' | 'material' | 'vendedor' | 'precio_exworks_mxn' | 'porcentaje_ganancia' | 'status' | 'periodo_inicio'
type SortDir = 'asc' | 'desc'

const statusConfig: Record<string, { label: string; bg: string; color: string }> = {
  borrador:  { label: 'Borrador',  bg: 'var(--chip-borrador-bg)',  color: 'var(--chip-borrador-fg)'  },
  pendiente: { label: 'Pendiente', bg: 'var(--chip-pendiente-bg)', color: 'var(--chip-pendiente-fg)' },
  aprobado:  { label: 'Aprobado',  bg: 'var(--chip-aprobado-bg)',  color: 'var(--chip-aprobado-fg)'  },
  publicado: { label: 'Publicado', bg: 'var(--chip-publicado-bg)', color: 'var(--chip-publicado-fg)' },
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

export default function TablaPrecios() {
  const navigate    = useNavigate()
  const { usuario } = useAuthStore()
  const { chips, text: busqueda, setOptions } = usePreciosFilterStore()

  const [registros, setRegistros] = useState<Registro[]>([])
  const [loading,   setLoading]   = useState(true)
  const [hoveredId, setHoveredId] = useState<number | null>(null)
  const { sortKey, sortDir, handleSort, clearSort } = useSortPrefs<SortKey>('precios')

  useEffect(() => {
    setLoading(true)
    api.get('/tabla-general/detalle')
      .then(res => {
        const data: Registro[] = res.data
        setRegistros(data)
        // Populate smart-search autocomplete options
        setOptions('vendedor', [...new Set(data.map(r => r.vendedor).filter(Boolean))].sort())
        setOptions('cliente',  [...new Set(data.map(r => r.cliente).filter(Boolean))].sort())
        setOptions('material', [...new Set(data.map(r => r.material).filter(Boolean))].sort())
        setOptions('planta',   [...new Set(data.map(r => r.planta).filter(Boolean))].sort())
      })
      .catch(err => console.error(err))
      .finally(() => setLoading(false))
  }, [])

const filtrados = useMemo(() => {
    let data = registros

    if (busqueda.trim()) {
      const q = busqueda.toLowerCase()
      data = data.filter(r =>
        r.cliente.toLowerCase().includes(q) || r.material.toLowerCase().includes(q) ||
        r.material_codigo.toLowerCase().includes(q) || r.planta.toLowerCase().includes(q) ||
        r.vendedor.toLowerCase().includes(q)
      )
    }

    for (const chip of chips) {
      switch (chip.field) {
        case 'cliente':    data = data.filter(r => r.cliente  === chip.value); break
        case 'vendedor':   data = data.filter(r => r.vendedor === chip.value); break
        case 'material':   data = data.filter(r => r.material === chip.value); break
        case 'planta':     data = data.filter(r => r.planta   === chip.value); break
        case 'status':     data = data.filter(r => r.status   === chip.value); break
        case 'fechaDesde': data = data.filter(r => r.periodo_inicio != null && r.periodo_inicio >= chip.value); break
        case 'fechaHasta': data = data.filter(r => r.periodo_inicio != null && r.periodo_inicio <= chip.value); break
      }
    }

    if (sortKey) {
      data = [...data].sort((a, b) => {
        if (sortKey === 'precio_exworks_mxn' || sortKey === 'porcentaje_ganancia') {
          const va = parseFloat(a[sortKey] || '0'), vb = parseFloat(b[sortKey] || '0')
          return sortDir === 'asc' ? va - vb : vb - va
        }
        return sortDir === 'asc'
          ? String(a[sortKey] || '').localeCompare(String(b[sortKey] || ''))
          : String(b[sortKey] || '').localeCompare(String(a[sortKey] || ''))
      })
    }
    return data
  }, [registros, busqueda, chips, sortKey, sortDir])

  const filtrosActivos = chips.length + (busqueda ? 1 : 0)

  const thStyle: React.CSSProperties = {
    fontFamily: 'Assistant, sans-serif', color: 'var(--c-text-3)',
    background: 'var(--c-surface-2)', borderBottom: '1px solid var(--c-border)',
    textAlign: 'left', padding: '10px 14px', fontSize: 11,
    fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', whiteSpace: 'nowrap',
  }

  const navbarActions = (
    <>
      {['vendedor', 'administrador'].includes(usuario?.rol || '') && (
        <button onClick={() => navigate('/precios/nuevo')}
          className="flex items-center gap-2 px-4 py-2 text-[13px] font-semibold rounded-lg text-white"
          style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)', boxShadow: '0 3px 10px rgba(79,70,229,0.35)', border: 'none', cursor: 'pointer' }}
          onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 4px 14px rgba(79,70,229,0.45)'}
          onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 3px 10px rgba(79,70,229,0.35)'}>
          <Plus size={14} /> Nueva combinación
        </button>
      )}
    </>
  )

  return (
    <Layout actions={navbarActions}>
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>Cargando…</p>
        </div>
      ) : registros.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center"
            style={{ background: 'rgba(79,70,229,0.08)', border: '1px solid rgba(79,70,229,0.15)' }}>
            <TrendingUp size={24} style={{ color: 'var(--c-accent)' }} />
          </div>
          <div className="text-center">
            <p className="text-[15px] font-semibold mb-1" style={{ color: 'var(--c-text-1)' }}>
              No hay combinaciones registradas
            </p>
            <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>
              Crea la primera combinación de precio para comenzar
            </p>
          </div>
          {['vendedor', 'administrador'].includes(usuario?.rol || '') && (
            <button onClick={() => navigate('/precios/nuevo')}
              className="flex items-center gap-2 px-4 py-2 text-[13px] font-semibold rounded-lg text-white"
              style={{ background: 'linear-gradient(135deg, #4f46e5, #6366f1)', boxShadow: '0 3px 10px rgba(79,70,229,0.35)', border: 'none', cursor: 'pointer' }}>
              <Plus size={14} /> Crear combinación
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-hidden"
          style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: 12, boxShadow: 'var(--c-card-shadow)' }}>

          {/* Table toolbar */}
          <div className="px-4 py-3 flex items-center justify-between"
            style={{ borderBottom: '1px solid var(--c-border)', background: 'var(--c-surface)' }}>
            <span className="text-[12px] font-medium" style={{ color: 'var(--c-text-3)' }}>
              {filtrados.length === registros.length
                ? `${registros.length} combinaciones`
                : `${filtrados.length} de ${registros.length} resultados`}
            </span>
            {sortKey && (
              <button onClick={clearSort}
                className="flex items-center gap-1 text-[11px] transition-colors"
                style={{ color: 'var(--c-text-3)', background: 'none', border: 'none', cursor: 'pointer' }}
                onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-1)'}
                onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-3)'}>
                <X size={10} /> Quitar orden
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm" style={{ tableLayout: 'fixed' }}>
              <colgroup>
                <col style={{ width: 48 }} />
                <col style={{ width: '15%' }} />
                <col style={{ width: '15%' }} />
                <col style={{ width: '11%' }} />
                <col style={{ width: 80 }} />
                <col style={{ width: 110 }} />
                <col style={{ width: 120 }} />
                <col style={{ width: 110 }} />
                <col style={{ width: 110 }} />
                <col style={{ width: 82 }} />
                <col style={{ width: 100 }} />
                <col style={{ width: 90 }} />
                <col style={{ width: 36 }} />
              </colgroup>
              <thead>
                <tr>
                  <th style={thStyle}>#</th>
                  <th style={{ ...thStyle, cursor: 'pointer' }} onClick={() => handleSort('material')}>
                    Material <SortIcon col="material" sortKey={sortKey} sortDir={sortDir} />
                  </th>
                  <th style={{ ...thStyle, cursor: 'pointer' }} onClick={() => handleSort('cliente')}>
                    Cliente <SortIcon col="cliente" sortKey={sortKey} sortDir={sortDir} />
                  </th>
                  <th style={{ ...thStyle, cursor: 'pointer' }} onClick={() => handleSort('vendedor')}>
                    Vendedor <SortIcon col="vendedor" sortKey={sortKey} sortDir={sortDir} />
                  </th>
                  <th style={thStyle}>Planta</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Base</th>
                  <th style={{ ...thStyle, textAlign: 'right', cursor: 'pointer' }} onClick={() => handleSort('precio_exworks_mxn')}>
                    MXN <SortIcon col="precio_exworks_mxn" sortKey={sortKey} sortDir={sortDir} />
                  </th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>USD</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Costo Var.</th>
                  <th style={{ ...thStyle, textAlign: 'right', cursor: 'pointer' }} onClick={() => handleSort('porcentaje_ganancia')}>
                    % Gan. <SortIcon col="porcentaje_ganancia" sortKey={sortKey} sortDir={sortDir} />
                  </th>
                  <th style={{ ...thStyle, cursor: 'pointer' }} onClick={() => handleSort('status')}>
                    Estado <SortIcon col="status" sortKey={sortKey} sortDir={sortDir} />
                  </th>
                  <th style={{ ...thStyle, cursor: 'pointer' }} onClick={() => handleSort('periodo_inicio')}>
                    Periodo <SortIcon col="periodo_inicio" sortKey={sortKey} sortDir={sortDir} />
                  </th>
                  <th style={{ ...thStyle, width: 28 }} />
                </tr>
              </thead>
              <tbody>
                {filtrados.length === 0 ? (
                  <tr>
                    <td colSpan={13} className="px-4 py-14 text-center">
                      <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>
                        Sin resultados para los filtros aplicados
                      </p>
                      {filtrosActivos > 0 && (
                        <button
                          onClick={() => usePreciosFilterStore.getState().clearAll()}
                          className="mt-2 text-[12px] font-medium"
                          style={{ color: 'var(--c-accent)', background: 'none', border: 'none', cursor: 'pointer' }}>
                          Limpiar filtros
                        </button>
                      )}
                    </td>
                  </tr>
                ) : filtrados.map((r, idx) => {
                  const s   = statusConfig[r.status] || statusConfig.borrador
                  const pct = parseFloat(r.porcentaje_ganancia || '0')
                  const min = parseFloat(r.ganancia_minima_pct  || '0')
                  const hov = hoveredId === r.id
                  return (
                    <tr key={r.id} className="cursor-pointer transition-colors"
                      style={{
                        borderBottom: '1px solid var(--c-row-border)',
                        background: hov ? 'var(--c-row-hover)' : idx % 2 === 1 ? 'var(--c-surface-2)' : 'transparent',
                      }}
                      onClick={() => navigate(`/precios/${r.id}`)}
                      onMouseEnter={() => setHoveredId(r.id)}
                      onMouseLeave={() => setHoveredId(null)}>
                      <td className="px-4 py-3 text-[11px] font-mono" style={{ color: 'var(--c-text-3)', verticalAlign: 'middle' }}>
                        {r.id}
                      </td>
                      <td className="px-4 py-3" style={{ overflow: 'hidden', verticalAlign: 'middle' }}>
                        <div className="text-[12px] font-semibold truncate" style={{ color: 'var(--c-text-1)' }}>{r.material}</div>
                        <div className="text-[10px] mt-0.5 font-mono truncate" style={{ color: 'var(--c-text-3)' }}>{r.material_codigo}</div>
                      </td>
                      <td className="px-4 py-3" style={{ overflow: 'hidden', verticalAlign: 'middle' }}>
                        <div className="text-[12px] truncate" style={{ color: 'var(--c-text-2)' }}>{r.cliente}</div>
                        <div className="text-[10px] mt-0.5 truncate" style={{ color: 'var(--c-text-3)' }}>{r.punto_entrega}</div>
                      </td>
                      <td className="px-4 py-3" style={{ overflow: 'hidden', verticalAlign: 'middle' }}>
                        <div className="text-[12px] truncate" style={{ color: 'var(--c-text-2)' }}>{r.vendedor}</div>
                      </td>
                      <td className="px-4 py-3 text-[12px]" style={{ color: 'var(--c-text-2)', verticalAlign: 'middle' }}>{r.planta}</td>
                      <td className="px-4 py-3" style={{ verticalAlign: 'middle' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '18px 1fr 36px', alignItems: 'center', gap: 4 }}>
                          <span>
                            {currencyFlagCode[r.moneda_base] && (
                              <span className={`fi fi-${currencyFlagCode[r.moneda_base]}`}
                                style={{ fontSize: 13, borderRadius: 2 }} />
                            )}
                          </span>
                          <span className="text-[12px] text-right" style={{ color: 'var(--c-text-2)', fontVariantNumeric: 'tabular-nums' }}>
                            {fmtBase(r.precio_base)}
                          </span>
                          <span className="text-[10px] font-semibold" style={{ color: 'var(--c-text-3)' }}>
                            {r.moneda_base}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right text-[12px] font-semibold" style={{ color: 'var(--c-text-1)', verticalAlign: 'middle' }}>
                        {fmt(r.precio_exworks_mxn)}
                      </td>
                      <td className="px-4 py-3 text-right text-[12px]" style={{ color: 'var(--c-text-2)', verticalAlign: 'middle' }}>
                        {fmt(r.precio_exworks_usd, 'USD')}
                      </td>
                      <td className="px-4 py-3 text-right text-[12px]" style={{ color: 'var(--c-text-2)', verticalAlign: 'middle' }}>
                        {fmt(r.costo_variable)}
                      </td>
                      <td className="px-4 py-3 text-right text-[12px] font-bold"
                        style={{ color: pct >= min ? 'var(--c-green)' : 'var(--c-red)', verticalAlign: 'middle' }}>
                        {fmtPct(r.porcentaje_ganancia)}
                      </td>
                      <td className="px-4 py-3" style={{ verticalAlign: 'middle' }}>
                        <span className="inline-flex items-center text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider"
                          style={{ background: s.bg, color: s.color }}>
                          {s.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[12px]" style={{ color: 'var(--c-text-3)', verticalAlign: 'middle' }}>
                        {r.periodo_inicio || '—'}
                      </td>
                      <td className="px-4 py-3 w-8" style={{ verticalAlign: 'middle' }}>
                        <ArrowRight size={13} className="transition-all duration-150"
                          style={{ color: 'var(--c-accent)', opacity: hov ? 1 : 0, transform: hov ? 'translateX(0)' : 'translateX(-4px)' }} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Layout>
  )
}
