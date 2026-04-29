import { create } from 'zustand'

export type SimFilterField = 'planta' | 'tendencia' | 'materialCodigo' | 'materialNombre' | 'costoMin' | 'costoMax'

export interface SimFilterChip {
  field: SimFilterField
  label: string
  value: string
  display: string
}

interface SimulacionFilterStore {
  chips: SimFilterChip[]
  options: Partial<Record<SimFilterField, string[]>>
  upsertChip: (chip: SimFilterChip) => void
  removeChip: (field: SimFilterField) => void
  clearAll: () => void
  setOptions: (field: SimFilterField, opts: string[]) => void
}

export const useSimulacionFilterStore = create<SimulacionFilterStore>((set) => ({
  chips: [],
  options: {},
  upsertChip: (chip) =>
    set((s) => ({
      chips: s.chips.some((c) => c.field === chip.field)
        ? s.chips.map((c) => (c.field === chip.field ? chip : c))
        : [...s.chips, chip],
    })),
  removeChip: (field) => set((s) => ({ chips: s.chips.filter((c) => c.field !== field) })),
  clearAll: () => set({ chips: [] }),
  setOptions: (field, opts) =>
    set((s) => ({ options: { ...s.options, [field]: opts } })),
}))
