import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Filter } from 'lucide-react'
import {
  applyColumnFilters,
  normalizeFilterToken,
  normalizeSearchText,
  uniqueFilterValues,
} from '../utils/columnFilters'

export interface UseColumnFiltersOptions<ColId extends string, T> {
  filterableCols: ColId[]
  data: T[]
  getValues: (row: T, col: ColId) => string[]
  colLabels: Record<ColId, string>
  labelFor?: (col: ColId, value: string) => string
  previewWhileOpen?: boolean
}

const defaultThStyle: CSSProperties = {
  fontFamily: 'Assistant, sans-serif',
  color: 'var(--c-text-3)',
  background: 'var(--c-surface-2)',
  borderBottom: '1px solid var(--c-border)',
  textAlign: 'left',
  padding: '10px 14px',
  fontSize: 11,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.07em',
  whiteSpace: 'nowrap',
}

export function useColumnFilters<ColId extends string, T>({
  filterableCols,
  data,
  getValues,
  colLabels,
  labelFor = (_col, value) => value || '—',
  previewWhileOpen = true,
}: UseColumnFiltersOptions<ColId, T>) {
  const [colFilters, setColFilters] = useState<Partial<Record<ColId, string[]>>>({})
  const [openColFilter, setOpenColFilter] = useState<ColId | null>(null)
  const [colFilterPos, setColFilterPos] = useState<{ top: number; left: number } | null>(null)
  const [colFilterQuery, setColFilterQuery] = useState('')
  const colFilterMenuRef = useRef<HTMLDivElement>(null)
  const colFilterBtnRef = useRef<HTMLButtonElement | null>(null)
  const colFilterQueryRef = useRef('')
  const openColFilterRef = useRef<ColId | null>(null)
  const colFilterOptionsRef = useRef<Partial<Record<ColId, string[]>>>({})

  colFilterQueryRef.current = colFilterQuery
  openColFilterRef.current = openColFilter

  const colFilterOptions = useMemo(() => {
    const opts: Partial<Record<ColId, string[]>> = {}
    for (const col of filterableCols) {
      opts[col] = uniqueFilterValues(data.flatMap(r => getValues(r, col)))
    }
    return opts
  }, [data, filterableCols, getValues])

  colFilterOptionsRef.current = colFilterOptions

  const matchingColOptions = (col: ColId, query: string) => {
    const all = colFilterOptionsRef.current[col] ?? []
    const q = normalizeSearchText(query)
    if (!q) return all
    return all.filter(v =>
      normalizeSearchText(labelFor(col, v)).includes(q)
      || normalizeSearchText(v).includes(q),
    )
  }

  const commitQueryIfNeeded = (col: ColId | null, query: string) => {
    if (!col || !query.trim()) return
    const matches = matchingColOptions(col, query)
    if (matches.length === 0) return
    setColFilters(prev => ({ ...prev, [col]: matches }))
  }

  const closeColFilterMenu = () => {
    commitQueryIfNeeded(openColFilterRef.current, colFilterQueryRef.current)
    setOpenColFilter(null)
    setColFilterQuery('')
  }

  const openColFilterMenu = (col: ColId, btn: HTMLButtonElement) => {
    if (openColFilter === col) {
      closeColFilterMenu()
      return
    }
    if (openColFilter) commitQueryIfNeeded(openColFilter, colFilterQuery)
    colFilterBtnRef.current = btn
    const rect = btn.getBoundingClientRect()
    setColFilterPos({ top: rect.bottom + 4, left: Math.min(rect.left, window.innerWidth - 300) })
    setOpenColFilter(col)
    setColFilterQuery('')
  }

  const toggleColFilterValue = (col: ColId, value: string) => {
    const valueKey = normalizeFilterToken(value)
    setColFilters(prev => {
      const current = prev[col] ?? []
      const exists = current.some(v => normalizeFilterToken(v) === valueKey)
      const next = exists
        ? current.filter(v => normalizeFilterToken(v) !== valueKey)
        : [...current, value]
      if (next.length === 0) {
        const rest = { ...prev }
        delete rest[col]
        return rest
      }
      return { ...prev, [col]: next }
    })
  }

  const selectMatchingColValues = (col: ColId) => {
    const matches = matchingColOptions(col, colFilterQuery)
    if (matches.length === 0) return
    setColFilters(prev => ({ ...prev, [col]: matches }))
    setColFilterQuery('')
  }

  const clearColFilter = (col: ColId) => {
    setColFilters(prev => {
      const rest = { ...prev }
      delete rest[col]
      return rest
    })
    if (openColFilter === col) setColFilterQuery('')
  }

  const clearAllColFilters = () => {
    setColFilters({})
    setOpenColFilter(null)
    setColFilterQuery('')
  }

  const selectedValuesForCol = (col: ColId): string[] => colFilters[col] ?? []

  const colColumnFilterActive = (col: ColId) =>
    selectedValuesForCol(col).length > 0
    || (openColFilter === col && Boolean(colFilterQuery.trim()))

  const colFiltersActivos = filterableCols.filter(col => selectedValuesForCol(col).length > 0).length

  useEffect(() => {
    if (!openColFilter) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (colFilterMenuRef.current?.contains(t) || colFilterBtnRef.current?.contains(t)) return
      closeColFilterMenu()
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [openColFilter])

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

  const filterRows = (rows: T[]) => applyColumnFilters(
    rows,
    filterableCols,
    colFilters,
    getValues,
    previewWhileOpen && openColFilter && colFilterQuery.trim()
      ? { col: openColFilter, query: colFilterQuery, labelFor }
      : undefined,
  )

  const renderFilterHeader = (
    col: ColId,
    label?: string,
    opts?: {
      thStyle?: CSSProperties
      align?: 'left' | 'right'
      sortButton?: ReactNode
      onHeaderClick?: () => void
    },
  ) => {
    const isFiltered = colColumnFilterActive(col)
    const filterCount = selectedValuesForCol(col).length
    const thStyle = { ...defaultThStyle, ...opts?.thStyle, textAlign: opts?.align ?? defaultThStyle.textAlign }
    return (
      <th style={thStyle} onClick={opts?.onHeaderClick}>
        <div className={`flex items-center gap-1 ${opts?.align === 'right' ? 'justify-end' : ''}`}>
          {opts?.sortButton ?? <span>{label ?? colLabels[col]}</span>}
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

  const colFilterPanel = openColFilter && colFilterPos ? createPortal(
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
          Filtrar: {colLabels[openColFilter]}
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
        {colFilterQuery.trim() ? (
          <button
            type="button"
            onClick={() => selectMatchingColValues(openColFilter)}
            className="text-[10px] font-semibold text-left"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-accent)', padding: 0 }}
          >
            Aplicar {matchingColOptions(openColFilter, colFilterQuery).length} coincidencias
          </button>
        ) : null}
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
              <span className="truncate">{labelFor(openColFilter, value)}</span>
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
  ) : null

  return {
    colFilters,
    colFilterPanel,
    renderFilterHeader,
    filterRows,
    colFiltersActivos,
    clearAllColFilters,
    clearColFilter,
    selectedValuesForCol,
    colColumnFilterActive,
    colFilterLabels: colLabels,
  }
}
