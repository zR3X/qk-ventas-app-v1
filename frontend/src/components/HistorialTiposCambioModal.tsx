import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { History, TrendingDown, TrendingUp, Minus, X } from 'lucide-react'
import ColumnFilterChips from './ColumnFilterChips'
import { useColumnFilters } from '../hooks/useColumnFilters'

export interface TipoCambioRow {
  id: number
  periodo: string
  moneda: string
  tasa: string
}

type Moneda = 'USD' | 'EUR' | 'YEN'

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
const MONEDAS: Moneda[] = ['USD', 'EUR', 'YEN']

const currencyFlagCode: Record<Moneda, string> = {
  USD: 'us', EUR: 'eu', YEN: 'jp',
}

const monedaLabel: Record<Moneda, string> = {
  USD: 'Dólar',
  EUR: 'Euro',
  YEN: 'Yen',
}

const ANIM_MS = 180
const PAGE_SIZE = 12

type HistColFilterId = 'periodo' | 'tasa' | 'var'
const FILTERABLE_COLS: HistColFilterId[] = ['periodo', 'tasa', 'var']
const COL_LABELS: Record<HistColFilterId, string> = {
  periodo: 'Periodo',
  tasa: 'Tasa',
  var: 'Var.',
}

interface HistDisplayRow extends TipoCambioRow {
  delta: number | null
  tasaLabel: string
  varLabel: string
}

function getHistFilterValues(row: HistDisplayRow, col: HistColFilterId): string[] {
  switch (col) {
    case 'periodo': return [row.periodo]
    case 'tasa': return [row.tasaLabel, row.tasa]
    case 'var': return [row.varLabel]
    default: return []
  }
}

function periodoSortKey(periodo: string): number {
  const [mes, anio] = periodo.split(' ')
  const m = MESES.indexOf(mes)
  const y = parseInt(anio, 10) || 0
  return y * 12 + (m >= 0 ? m : 0)
}

function fmtTasa(tasa: string) {
  const n = parseFloat(tasa)
  if (Number.isNaN(n)) return tasa
  return n >= 10 ? n.toFixed(2) : n.toFixed(4).replace(/\.?0+$/, '') || '0'
}

interface HistorialTiposCambioModalProps {
  open: boolean
  monedaInicial: Moneda
  rows: TipoCambioRow[]
  onClose: () => void
}

export default function HistorialTiposCambioModal({
  open,
  monedaInicial,
  rows,
  onClose,
}: HistorialTiposCambioModalProps) {
  const [mounted, setMounted] = useState(false)
  const [closing, setClosing] = useState(false)
  const [moneda, setMoneda] = useState<Moneda>(monedaInicial)
  const [page, setPage] = useState(0)

  useEffect(() => {
    if (open) {
      setMounted(true)
      setClosing(false)
      setMoneda(monedaInicial)
      setPage(0)
      return
    }
    setClosing(true)
    const t = window.setTimeout(() => {
      setMounted(false)
      setClosing(false)
    }, ANIM_MS)
    return () => window.clearTimeout(t)
  }, [open, monedaInicial])

  useEffect(() => {
    if (!open || !mounted || closing) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, mounted, closing, onClose])

  const historial = useMemo((): HistDisplayRow[] => {
    const sorted = rows
      .filter(r => r.moneda === moneda)
      .slice()
      .sort((a, b) => periodoSortKey(b.periodo) - periodoSortKey(a.periodo))

    return sorted.map((r, i) => {
      const actual = parseFloat(r.tasa)
      const anterior = i < sorted.length - 1 ? parseFloat(sorted[i + 1].tasa) : NaN
      let delta: number | null = null
      if (!Number.isNaN(actual) && !Number.isNaN(anterior) && anterior !== 0) {
        delta = ((actual - anterior) / anterior) * 100
      }
      const varLabel = delta == null ? '—' : `${Math.abs(delta).toFixed(2)}%`
      return {
        ...r,
        delta,
        tasaLabel: fmtTasa(r.tasa),
        varLabel,
      }
    })
  }, [rows, moneda])

  const {
    colFilterPanel,
    renderFilterHeader,
    filterRows,
    colFiltersActivos,
    clearAllColFilters,
    clearColFilter,
    selectedValuesForCol,
    colFilterLabels,
  } = useColumnFilters<HistColFilterId, HistDisplayRow>({
    filterableCols: FILTERABLE_COLS,
    data: historial,
    getValues: getHistFilterValues,
    colLabels: COL_LABELS,
  })

  const historialFiltrado = useMemo(
    () => filterRows(historial),
    [historial, filterRows, colFiltersActivos],
  )

  const totalPages = Math.max(1, Math.ceil(historialFiltrado.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const pageRows = historialFiltrado.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)

  useEffect(() => {
    setPage(0)
  }, [moneda, colFiltersActivos])

  if (!mounted) return null

  const phase = closing ? 'out' : 'in'
  const actual = historialFiltrado[0]

  return createPortal(
    <>
      {colFilterPanel}
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4"
      style={{
        background: 'rgba(15, 23, 42, 0.45)',
        animation: `confirmBackdrop${phase === 'in' ? 'In' : 'Out'} ${ANIM_MS}ms ease both`,
      }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="historial-tc-title"
        className="w-full max-w-[480px] rounded-2xl overflow-hidden flex flex-col"
        style={{
          background: 'var(--c-surface)',
          border: '1px solid var(--c-border)',
          boxShadow: '0 24px 48px rgba(0,0,0,0.22)',
          maxHeight: 'min(80vh, 640px)',
          animation: `confirmPanel${phase === 'in' ? 'In' : 'Out'} ${ANIM_MS}ms cubic-bezier(0.22, 1, 0.36, 1) both`,
        }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 px-5 pt-5 pb-3 flex-shrink-0">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{
              background: 'rgba(0,174,142,0.1)',
              border: '1px solid rgba(0,174,142,0.2)',
            }}
          >
            <History size={18} style={{ color: 'var(--c-accent)' }} />
          </div>
          <div className="flex-1 min-w-0 pt-0.5">
            <h2
              id="historial-tc-title"
              className="text-[15px] font-bold leading-tight"
              style={{
                fontFamily: 'Red Hat Display, sans-serif',
                color: 'var(--c-text-1)',
                letterSpacing: '-0.01em',
              }}
            >
              Historial de tipos de cambio
            </h2>
            <p className="text-[12px] mt-1" style={{ color: 'var(--c-text-3)' }}>
              {actual
                ? `${monedaLabel[moneda]} · último: ${fmtTasa(actual.tasa)} (${actual.periodo})`
                : `Sin registros para ${monedaLabel[moneda]}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--c-text-3)' }}
            aria-label="Cerrar"
          >
            <X size={14} />
          </button>
        </div>

        <div className="px-5 pb-3 flex-shrink-0">
          <div
            className="flex rounded-lg overflow-hidden"
            style={{ border: '1px solid var(--c-border)' }}
          >
            {MONEDAS.map(m => (
              <button
                key={m}
                type="button"
                onClick={() => setMoneda(m)}
                className="flex-1 flex items-center justify-center gap-1.5 px-2 py-2 text-[12px] font-semibold transition-colors"
                style={{
                  background: moneda === m ? 'var(--c-accent)' : 'transparent',
                  color: moneda === m ? '#fff' : 'var(--c-text-3)',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                <span
                  className={`fi fi-${currencyFlagCode[m]}`}
                  style={{
                    fontSize: 12,
                    borderRadius: 2,
                    lineHeight: 1,
                    opacity: moneda === m ? 1 : 0.85,
                  }}
                />
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto px-5 pb-2">
          {pageRows.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>
                No hay historial para esta moneda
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
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    {renderFilterHeader('periodo', 'Periodo', {
                      thStyle: {
                        padding: '8px 0',
                        fontSize: 10,
                        letterSpacing: '0.05em',
                        position: 'sticky',
                        top: 0,
                        background: 'var(--c-surface)',
                        zIndex: 1,
                      },
                    })}
                    {renderFilterHeader('tasa', 'Tasa', {
                      thStyle: {
                        padding: '8px 0',
                        fontSize: 10,
                        letterSpacing: '0.05em',
                        position: 'sticky',
                        top: 0,
                        background: 'var(--c-surface)',
                        zIndex: 1,
                      },
                      align: 'right',
                    })}
                    {renderFilterHeader('var', 'Var.', {
                      thStyle: {
                        padding: '8px 0',
                        fontSize: 10,
                        letterSpacing: '0.05em',
                        position: 'sticky',
                        top: 0,
                        background: 'var(--c-surface)',
                        zIndex: 1,
                      },
                      align: 'right',
                    })}
                  </tr>
                </thead>
              <tbody>
                {pageRows.map((r, idx) => {
                  const isLatest = safePage === 0 && idx === 0
                  const delta = r.delta
                  const up = delta != null && delta > 0.0001
                  const down = delta != null && delta < -0.0001
                  return (
                    <tr key={r.id}>
                      <td
                        className="py-2.5 text-[12px] font-medium"
                        style={{
                          color: 'var(--c-text-1)',
                          borderBottom: '1px solid var(--c-border)',
                        }}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {r.periodo}
                          {isLatest && (
                            <span
                              className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded"
                              style={{
                                background: 'rgba(0,174,142,0.12)',
                                color: 'var(--c-accent)',
                              }}
                            >
                              Actual
                            </span>
                          )}
                        </span>
                      </td>
                      <td
                        className="py-2.5 text-[12px] font-semibold tabular-nums text-right"
                        style={{
                          color: 'var(--c-text-1)',
                          borderBottom: '1px solid var(--c-border)',
                          fontFamily: 'Red Hat Display, sans-serif',
                        }}
                      >
                        {fmtTasa(r.tasa)}
                      </td>
                      <td
                        className="py-2.5 text-[11px] font-semibold tabular-nums text-right"
                        style={{ borderBottom: '1px solid var(--c-border)' }}
                      >
                        {delta == null ? (
                          <span style={{ color: 'var(--c-text-3)' }}>—</span>
                        ) : (
                          <span
                            className="inline-flex items-center justify-end gap-0.5"
                            style={{
                              color: up ? 'var(--c-green)' : down ? 'var(--c-red)' : 'var(--c-text-3)',
                            }}
                          >
                            {up ? <TrendingUp size={11} /> : down ? <TrendingDown size={11} /> : <Minus size={11} />}
                            {Math.abs(delta).toFixed(2)}%
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
                </tbody>
              </table>
            </>
          )}
        </div>

        {historialFiltrado.length > PAGE_SIZE && (
          <div
            className="flex items-center justify-between gap-2 px-5 py-3 flex-shrink-0"
            style={{ borderTop: '1px solid var(--c-border)', background: 'var(--c-surface-2)' }}
          >
            <button
              type="button"
              disabled={safePage <= 0}
              onClick={() => setPage(p => Math.max(0, p - 1))}
              className="text-[12px] font-semibold px-3 py-1.5 rounded-lg"
              style={{
                background: 'var(--c-surface)',
                border: '1px solid var(--c-border)',
                color: safePage <= 0 ? 'var(--c-text-3)' : 'var(--c-text-2)',
                cursor: safePage <= 0 ? 'default' : 'pointer',
                opacity: safePage <= 0 ? 0.5 : 1,
              }}
            >
              Anterior
            </button>
            <span className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--c-text-3)' }}>
              Página {safePage + 1} de {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
              className="text-[12px] font-semibold px-3 py-1.5 rounded-lg"
              style={{
                background: 'var(--c-surface)',
                border: '1px solid var(--c-border)',
                color: safePage >= totalPages - 1 ? 'var(--c-text-3)' : 'var(--c-text-2)',
                cursor: safePage >= totalPages - 1 ? 'default' : 'pointer',
                opacity: safePage >= totalPages - 1 ? 0.5 : 1,
              }}
            >
              Siguiente
            </button>
          </div>
        )}
      </div>
    </div>
    </>,
    document.body,
  )
}
