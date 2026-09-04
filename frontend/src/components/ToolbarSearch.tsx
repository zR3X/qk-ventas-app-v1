import { Search, X } from 'lucide-react'

interface ToolbarSearchProps {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}

export default function ToolbarSearch({ value, onChange, placeholder = 'Buscar…' }: ToolbarSearchProps) {
  return (
    <div className="relative w-full" style={{ maxWidth: 420 }}>
      <Search size={13}
        className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
        style={{ color: 'var(--c-text-3)' }} />
      <input
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full text-[13px] transition-all"
        style={{
          background: 'var(--c-surface-2)', border: '1px solid var(--c-border)',
          borderRadius: 8, padding: '6px 30px 6px 30px', color: 'var(--c-text-1)', outline: 'none',
        }}
        onFocus={e => {
          ;(e.target as HTMLInputElement).style.borderColor = 'var(--c-accent)'
          ;(e.target as HTMLInputElement).style.boxShadow = '0 0 0 3px rgba(0,174,142,0.1)'
        }}
        onBlur={e => {
          ;(e.target as HTMLInputElement).style.borderColor = 'var(--c-border)'
          ;(e.target as HTMLInputElement).style.boxShadow = 'none'
        }}
      />
      {value && (
        <button type="button" onClick={() => onChange('')}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 transition-colors"
          style={{ color: 'var(--c-text-3)', background: 'none', border: 'none', cursor: 'pointer' }}
          onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-1)'}
          onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-3)'}>
          <X size={12} />
        </button>
      )}
    </div>
  )
}
