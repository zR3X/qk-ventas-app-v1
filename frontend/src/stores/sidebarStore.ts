import { create } from 'zustand'

interface SidebarState {
  collapsed: boolean
  mobileOpen: boolean
  toggle: () => void
  setCollapsed: (v: boolean) => void
  openMobile: () => void
  closeMobile: () => void
  toggleMobile: () => void
}

const saved = localStorage.getItem('sidebar_collapsed') === '1'

export const useSidebarStore = create<SidebarState>((set) => ({
  collapsed: saved,
  mobileOpen: false,
  toggle: () =>
    set((s) => {
      const next = !s.collapsed
      localStorage.setItem('sidebar_collapsed', next ? '1' : '0')
      return { collapsed: next }
    }),
  setCollapsed: (v) => {
    localStorage.setItem('sidebar_collapsed', v ? '1' : '0')
    set({ collapsed: v })
  },
  openMobile: () => set({ mobileOpen: true }),
  closeMobile: () => set({ mobileOpen: false }),
  toggleMobile: () => set((s) => ({ mobileOpen: !s.mobileOpen })),
}))
