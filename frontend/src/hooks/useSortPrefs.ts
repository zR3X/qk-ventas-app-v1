import { useState } from 'react'

export type SortDir = 'asc' | 'desc'

function load<K extends string>(key: string, defaultKey: K | null, defaultDir: SortDir): { sortKey: K | null; sortDir: SortDir } {
  try {
    const raw = localStorage.getItem(`sort_${key}`)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed.sortKey !== 'undefined') return parsed
    }
  } catch { /* ignore */ }
  return { sortKey: defaultKey, sortDir: defaultDir }
}

export function useSortPrefs<K extends string>(
  key: string,
  defaultKey: K | null = null,
  defaultDir: SortDir = 'asc',
) {
  const [state, setState] = useState<{ sortKey: K | null; sortDir: SortDir }>(() =>
    load(key, defaultKey, defaultDir)
  )

  const handleSort = (col: K) => {
    setState(prev => {
      const next = prev.sortKey === col
        ? { sortKey: col, sortDir: prev.sortDir === 'asc' ? 'desc' as SortDir : 'asc' as SortDir }
        : { sortKey: col, sortDir: 'asc' as SortDir }
      localStorage.setItem(`sort_${key}`, JSON.stringify(next))
      return next
    })
  }

  const clearSort = () => {
    setState({ sortKey: null, sortDir: 'asc' })
    localStorage.removeItem(`sort_${key}`)
  }

  const setSort = (sortKey: K | null, sortDir: SortDir = 'asc') => {
    if (!sortKey) {
      clearSort()
      return
    }
    const next = { sortKey, sortDir }
    localStorage.setItem(`sort_${key}`, JSON.stringify(next))
    setState(next)
  }

  return { ...state, handleSort, clearSort, setSort }
}
