import { Sun, Moon } from 'lucide-react'
import { useThemeStore } from '../stores/themeStore'
import TiposCambioNav from './TiposCambioNav'

export default function ThemeToggle() {
  const { theme, toggleTheme } = useThemeStore()

  return (
    <div className="flex items-center gap-2.5">
      <TiposCambioNav />
      <button
        type="button"
        onClick={toggleTheme}
        title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
        className="w-8 h-8 flex items-center justify-center rounded-lg transition-all duration-150 flex-shrink-0"
        style={{ background: 'var(--c-surface-2)', border: '1px solid var(--c-border)', color: 'var(--c-text-3)', cursor: 'pointer' }}
        onMouseEnter={e => {
          ;(e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--c-accent)'
          ;(e.currentTarget as HTMLButtonElement).style.color = 'var(--c-accent)'
        }}
        onMouseLeave={e => {
          ;(e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--c-border)'
          ;(e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-3)'
        }}
      >
        {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
      </button>
    </div>
  )
}
