import { useState, useEffect, useCallback } from 'react'
import api from '../services/api'
import type { FilterChip } from '../stores/preciosFilterStore'
import type { SortDir } from './useSortPrefs'

export type ColFiltersState = Partial<Record<string, string[]>>

export interface PlantillaState {
  chips: FilterChip[]
  text: string
  colFilters?: ColFiltersState
  columns?: string[]
  sortKey?: string | null
  sortDir?: SortDir
  view?: 'dashboard' | 'tabla' | 'tendencias'
  filtroVendedor?: 'mio' | 'todos'
  es_default?: boolean
}

export interface FiltroFavorito {
  id: number
  nombre: string
  chips: FilterChip[]
  text: string
  colFilters?: ColFiltersState
  columns?: string[]
  sortKey?: string | null
  sortDir?: SortDir
  view?: 'dashboard' | 'tabla' | 'tendencias'
  filtroVendedor?: 'mio' | 'todos'
  es_default?: boolean
  created_at: string | null
}

interface RawFavorito {
  id: number
  nombre: string
  filtros_json: string
  created_at: string | null
}

function parseColFilters(raw: unknown): ColFiltersState | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const out: ColFiltersState = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(value) && value.every(v => typeof v === 'string')) {
      const vals = value.filter(Boolean)
      if (vals.length > 0) out[key] = vals
    }
  }
  return Object.keys(out).length > 0 ? out : undefined
}

function parseState(raw: string): PlantillaState {
  try {
    const parsed = JSON.parse(raw) as Partial<PlantillaState>
    return {
      chips: Array.isArray(parsed.chips) ? parsed.chips : [],
      text: typeof parsed.text === 'string' ? parsed.text : '',
      colFilters: parseColFilters(parsed.colFilters),
      columns: Array.isArray(parsed.columns) ? parsed.columns : undefined,
      sortKey: parsed.sortKey ?? undefined,
      sortDir: parsed.sortDir === 'desc' ? 'desc' : parsed.sortDir === 'asc' ? 'asc' : undefined,
      view: parsed.view === 'tendencias' || parsed.view === 'tabla' || parsed.view === 'dashboard'
        ? parsed.view
        : parsed.view === 'busqueda'
          ? 'tabla'
          : undefined,
      filtroVendedor: parsed.filtroVendedor === 'mio' || parsed.filtroVendedor === 'todos'
        ? parsed.filtroVendedor
        : undefined,
      es_default: parsed.es_default === true,
    }
  } catch {
    return { chips: [], text: '' }
  }
}

function serializeState(state: PlantillaState): string {
  return JSON.stringify({
    chips: state.chips,
    text: state.text,
    colFilters: state.colFilters ?? {},
    columns: state.columns,
    sortKey: state.sortKey ?? null,
    sortDir: state.sortDir ?? 'asc',
    view: state.view ?? 'tabla',
    filtroVendedor: state.filtroVendedor,
    es_default: state.es_default === true,
  })
}

function toFavorito(r: RawFavorito): FiltroFavorito {
  const state = parseState(r.filtros_json)
  return {
    id: r.id,
    nombre: r.nombre,
    chips: state.chips,
    text: state.text,
    colFilters: state.colFilters,
    columns: state.columns,
    sortKey: state.sortKey,
    sortDir: state.sortDir,
    view: state.view,
    filtroVendedor: state.filtroVendedor,
    es_default: state.es_default === true,
    created_at: r.created_at,
  }
}

export function useFiltrosFavoritos() {
  const [favoritos, setFavoritos] = useState<FiltroFavorito[]>([])
  const [loading, setLoading] = useState(false)

  const cargar = useCallback(() => {
    setLoading(true)
    api.get('/filtros-favoritos/')
      .then(res => {
        setFavoritos((res.data as RawFavorito[]).map(toFavorito))
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { cargar() }, [cargar])

  const guardar = useCallback(async (nombre: string, state: PlantillaState) => {
    const filtros_json = serializeState(state)
    const res = await api.post('/filtros-favoritos/', { nombre, filtros_json })
    const nuevo = toFavorito(res.data as RawFavorito)
    setFavoritos(prev => [nuevo, ...prev])
    return nuevo
  }, [])

  const actualizar = useCallback(async (id: number, nombre: string, state: PlantillaState) => {
    const filtros_json = serializeState(state)
    const res = await api.put(`/filtros-favoritos/${id}`, {
      nombre: nombre.trim(),
      filtros_json,
    })
    const actualizado = toFavorito(res.data as RawFavorito)
    setFavoritos(prev => prev.map(f => f.id === id ? actualizado : f))
    return actualizado
  }, [])

  const eliminar = useCallback(async (id: number) => {
    await api.delete(`/filtros-favoritos/${id}`)
    setFavoritos(prev => prev.filter(f => f.id !== id))
  }, [])

  const marcarComoDefault = useCallback(async (id: number, activo = true) => {
    const snapshot = favoritos
    await Promise.all(snapshot.map(f => {
      const state: PlantillaState = {
        chips: f.chips,
        text: f.text,
        colFilters: f.colFilters,
        columns: f.columns,
        sortKey: f.sortKey,
        sortDir: f.sortDir,
        view: f.view,
        filtroVendedor: f.filtroVendedor,
        es_default: activo ? f.id === id : false,
      }
      return api.put(`/filtros-favoritos/${f.id}`, {
        nombre: f.nombre.trim(),
        filtros_json: serializeState(state),
      })
    }))
    setFavoritos(prev => prev.map(f => ({
      ...f,
      es_default: activo ? f.id === id : false,
    })))
  }, [favoritos])

  return { favoritos, loading, guardar, actualizar, eliminar, marcarComoDefault }
}
