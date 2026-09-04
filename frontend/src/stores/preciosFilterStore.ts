import { create } from 'zustand'

export type FilterField = 'vendedor' | 'cliente' | 'material' | 'status' | 'fechaDesde' | 'fechaHasta'

export interface FilterChip {
  field: FilterField
  label: string
  value: string
  display: string
}

interface PreciosFilterStore {
  chips: FilterChip[]
  text: string
  options: Partial<Record<FilterField, string[]>>
  setText: (q: string) => void
  upsertChip: (chip: FilterChip) => void
  removeChip: (field: FilterField) => void
  clearAll: () => void
  setOptions: (field: FilterField, opts: string[]) => void
}

export const usePreciosFilterStore = create<PreciosFilterStore>((set) => ({
  chips: [],
  text: '',
  options: {},
  setText: (text) => set({ text }),
  upsertChip: (chip) =>
    set((s) => ({
      chips: s.chips.some((c) => c.field === chip.field)
        ? s.chips.map((c) => (c.field === chip.field ? chip : c))
        : [...s.chips, chip],
    })),
  removeChip: (field) => set((s) => ({ chips: s.chips.filter((c) => c.field !== field) })),
  clearAll: () => set((s) => (s.chips.length === 0 && s.text === '' ? s : { chips: [], text: '' })),
  setOptions: (field, opts) =>
    set((s) => ({ options: { ...s.options, [field]: opts } })),
}))
