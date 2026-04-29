import { useState, useRef, useEffect } from 'react'
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react'

const MESES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']

function parsePeriodo(value: string): { month: number; year: number } {
  const parts = value.split(' ')
  const month = MESES.indexOf(parts[0])
  const year = parseInt(parts[1]) || new Date().getFullYear()
  return { month: month >= 0 ? month : new Date().getMonth(), year }
}

function formatPeriodo(month: number, year: number): string {
  return `${MESES[month]} ${year}`
}

interface MonthPickerProps {
  value: string
  onChange: (v: string) => void
  style?: React.CSSProperties
}

export default function MonthPicker({ value, onChange, style }: MonthPickerProps) {
  const { month: initMonth, year: initYear } = parsePeriodo(value)
  const [open, setOpen] = useState(false)
  const [navYear, setNavYear] = useState(initYear)
  const ref = useRef<HTMLDivElement>(null)

  // Sync navYear when value changes externally
  useEffect(() => {
    setNavYear(parsePeriodo(value).year)
  }, [value])

  // Close on outside click
  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const selectedMonth = parsePeriodo(value).month
  const selectedYear = parsePeriodo(value).year

  const select = (month: number) => {
    onChange(formatPeriodo(month, navYear))
    setOpen(false)
  }

  const baseStyle: React.CSSProperties = {
    background: 'var(--c-surface-2)',
    border: '1px solid var(--c-border-2)',
    color: 'var(--c-text-1)',
    borderRadius: '8px',
    fontSize: '13px',
    outline: 'none',
    width: '100%',
    padding: '8px 12px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...style,
  }

  return (
    <div ref={ref} style={{ position: 'relative', width: '100%' }}>
      {/* Trigger */}
      <button type="button" onClick={() => setOpen(v => !v)} style={baseStyle}>
        <span>{value || 'Selecciona periodo'}</span>
        <Calendar size={13} style={{ color: 'var(--c-text-3)', flexShrink: 0 }} />
      </button>

      {/* Dropdown */}
      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 6px)', left: 0, zIndex: 100,
          background: 'var(--c-surface)', border: '1px solid var(--c-border)',
          borderRadius: '12px', padding: '12px', width: '220px',
          boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
        }}>
          {/* Year navigation */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
            <button type="button" onClick={() => setNavYear(y => y - 1)}
              style={{ background: 'var(--c-surface-2)', border: '1px solid var(--c-border)', borderRadius: '6px', padding: '4px 6px', cursor: 'pointer', color: 'var(--c-text-2)', display: 'flex', alignItems: 'center' }}>
              <ChevronLeft size={13} />
            </button>
            <span style={{ fontFamily: 'Red Hat Display, sans-serif', fontWeight: 700, fontSize: '13px', color: 'var(--c-text-1)' }}>
              {navYear}
            </span>
            <button type="button" onClick={() => setNavYear(y => y + 1)}
              style={{ background: 'var(--c-surface-2)', border: '1px solid var(--c-border)', borderRadius: '6px', padding: '4px 6px', cursor: 'pointer', color: 'var(--c-text-2)', display: 'flex', alignItems: 'center' }}>
              <ChevronRight size={13} />
            </button>
          </div>

          {/* Month grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px' }}>
            {MESES.map((m, i) => {
              const isSelected = i === selectedMonth && navYear === selectedYear
              return (
                <button
                  key={m} type="button"
                  onClick={() => select(i)}
                  style={{
                    padding: '7px 4px',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontWeight: isSelected ? 700 : 500,
                    cursor: 'pointer',
                    border: isSelected ? '1px solid var(--c-accent)' : '1px solid transparent',
                    background: isSelected ? 'rgba(79,70,229,0.12)' : 'transparent',
                    color: isSelected ? 'var(--c-accent)' : 'var(--c-text-2)',
                    transition: 'all 0.1s',
                  }}
                  onMouseEnter={e => { if (!isSelected) (e.currentTarget as HTMLButtonElement).style.background = 'var(--c-surface-2)' }}
                  onMouseLeave={e => { if (!isSelected) (e.currentTarget as HTMLButtonElement).style.background = 'transparent' }}
                >
                  {m}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
