import { create } from 'zustand'

export type SimFilterField = 'tendencia'

export interface SimFilterChip {
  field: SimFilterField
  label: string
  value: string
  display: string
}

interface SimulacionFilterStore {
  text: string
  chips: SimFilterChip[]
  setText: (text: string) => void
  upsertChip: (chip: SimFilterChip) => void
  removeChip: (field: SimFilterField) => void
  clearAll: () => void
}

export const useSimulacionFilterStore = create<SimulacionFilterStore>((set) => ({
  text: '',
  chips: [],
  setText: (text) => set({ text }),
  upsertChip: (chip) =>
    set((s) => ({
      chips: s.chips.some((c) => c.field === chip.field)
        ? s.chips.map((c) => (c.field === chip.field ? chip : c))
        : [...s.chips, chip],
    })),
  removeChip: (field) => set((s) => ({ chips: s.chips.filter((c) => c.field !== field) })),
  clearAll: () => set((s) => (s.chips.length === 0 && s.text === '' ? s : { chips: [], text: '' })),
}))
