function toFilterString(value: unknown): string {
  if (value == null) return ''
  return typeof value === 'string' ? value : String(value)
}

export function normalizeSearchText(value: unknown): string {
  const text = toFilterString(value)
  if (!text) return ''
  return text
    .replace(/\u00a0/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function normalizeFilterToken(value: unknown): string {
  return normalizeSearchText(value)
}

export function uniqueFilterValues(values: unknown[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const v of values) {
    const display = toFilterString(v)
    const key = normalizeFilterToken(display)
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(display)
  }
  return out.sort((a, b) => a.localeCompare(b, 'es'))
}

export function rowMatchesColFilter<T, ColId extends string>(
  row: T,
  col: ColId,
  selected: string[],
  getValues: (row: T, col: ColId) => string[],
): boolean {
  if (selected.length === 0) return true
  const targets = new Set(selected.map(normalizeFilterToken).filter(Boolean))
  return getValues(row, col).some(value => targets.has(normalizeFilterToken(value)))
}

export function rowMatchesColFilterPreview<T, ColId extends string>(
  row: T,
  col: ColId,
  query: string,
  getValues: (row: T, col: ColId) => string[],
  labelFor: (col: ColId, value: string) => string,
): boolean {
  const tokens = normalizeSearchText(query).split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return true
  const haystack = normalizeSearchText(
    getValues(row, col).map(v => labelFor(col, toFilterString(v))).join(' '),
  )
  return tokens.every(token => haystack.includes(token))
}

export function applyColumnFilters<T, ColId extends string>(
  rows: T[],
  filterableCols: ColId[],
  colFilters: Partial<Record<ColId, string[]>>,
  getValues: (row: T, col: ColId) => string[],
  preview?: {
    col: ColId | null
    query: string
    labelFor: (col: ColId, value: string) => string
  },
): T[] {
  let data = rows
  for (const col of filterableCols) {
    const selected = colFilters[col]
    if (selected?.length) {
      data = data.filter(r => rowMatchesColFilter(r, col, selected, getValues))
    }
  }
  if (preview?.col && preview.query.trim()) {
    const { col, query, labelFor } = preview
    data = data.filter(r => rowMatchesColFilterPreview(r, col, query, getValues, labelFor))
  }
  return data
}
