import { X } from 'lucide-react'

interface ColumnFilterChipsProps<ColId extends string> {
  filterableCols: ColId[]
  selectedValuesForCol: (col: ColId) => string[]
  colFilterLabels: Record<ColId, string>
  clearColFilter: (col: ColId) => void
  clearAllColFilters: () => void
  labelFor?: (col: ColId, value: string) => string
}

export default function ColumnFilterChips<ColId extends string>({
  filterableCols,
  selectedValuesForCol,
  colFilterLabels,
  clearColFilter,
  clearAllColFilters,
  labelFor = (_col, value) => value,
}: ColumnFilterChipsProps<ColId>) {
  const hasAny = filterableCols.some(col => selectedValuesForCol(col).length > 0)
  if (!hasAny) return null

  return (
    <div
      className="px-3 py-2 flex flex-wrap items-center gap-1.5"
      style={{ borderBottom: '1px solid var(--c-border)' }}
    >
      {filterableCols.map(col => {
        const vals = selectedValuesForCol(col)
        if (vals.length === 0) return null
        return vals.map(value => (
          <button
            key={`${col}-${value}`}
            type="button"
            onClick={() => clearColFilter(col)}
            className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-lg"
            style={{
              background: 'rgba(0,174,142,0.1)',
              color: 'var(--c-accent)',
              border: '1px solid rgba(0,174,142,0.25)',
              cursor: 'pointer',
            }}
          >
            <span className="opacity-70">{colFilterLabels[col]}:</span> {labelFor(col, value)}
            <X size={10} />
          </button>
        ))
      })}
      <button
        type="button"
        onClick={clearAllColFilters}
        className="text-[11px] font-semibold ml-1"
        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-text-3)' }}
      >
        Limpiar todo
      </button>
    </div>
  )
}
