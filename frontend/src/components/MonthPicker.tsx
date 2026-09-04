import { useState, useRef, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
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
  compact?: boolean
  /** Si se pasa, solo se pueden elegir periodos con datos (p. ej. tipos de cambio). */
  availablePeriods?: string[]
}

export default function MonthPicker({
  value,
  onChange,
  style,
  compact,
  availablePeriods,
}: MonthPickerProps) {
  const { year: initYear } = parsePeriodo(value)
  const [open, setOpen] = useState(false)
  const [navYear, setNavYear] = useState(initYear)
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const availableSet = useMemo(
    () => (availablePeriods ? new Set(availablePeriods) : null),
    [availablePeriods],
  )

  const yearsWithData = useMemo(() => {
    if (!availableSet || availableSet.size === 0) return null
    const years = new Set<number>()
    for (const p of availableSet) {
      const y = parsePeriodo(p).year
      if (Number.isFinite(y)) years.add(y)
    }
    return [...years].sort((a, b) => a - b)
  }, [availableSet])

  useEffect(() => {
    setNavYear(parsePeriodo(value).year)
  }, [value])

  useEffect(() => {
    if (!open) {
      setMenuPos(null)
      return
    }

    const updatePos = () => {
      const el = triggerRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const menuW = 220
      const left = Math.min(rect.left, window.innerWidth - menuW - 8)
      setMenuPos({
        top: rect.bottom + 6,
        left: Math.max(8, left),
      })
    }

    updatePos()
    window.addEventListener('resize', updatePos)
    window.addEventListener('scroll', updatePos, true)
    return () => {
      window.removeEventListener('resize', updatePos)
      window.removeEventListener('scroll', updatePos, true)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      const t = e.target as Node
      if (triggerRef.current?.contains(t)) return
      if (menuRef.current?.contains(t)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const selectedMonth = parsePeriodo(value).month
  const selectedYear = parsePeriodo(value).year

  const monthAvailable = (month: number, year: number) => {
    if (!availableSet) return true
    return availableSet.has(formatPeriodo(month, year))
  }

  const monthsInNavYear = MESES
    .map((label, i) => ({ label, i }))
    .filter(({ i }) => monthAvailable(i, navYear))

  const canPrevYear = yearsWithData
    ? yearsWithData.some(y => y < navYear)
    : true
  const canNextYear = yearsWithData
    ? yearsWithData.some(y => y > navYear)
    : true

  const goPrevYear = () => {
    if (!yearsWithData) {
      setNavYear(y => y - 1)
      return
    }
    const prev = [...yearsWithData].reverse().find(y => y < navYear)
    if (prev != null) setNavYear(prev)
  }

  const goNextYear = () => {
    if (!yearsWithData) {
      setNavYear(y => y + 1)
      return
    }
    const next = yearsWithData.find(y => y > navYear)
    if (next != null) setNavYear(next)
  }

  const select = (month: number) => {
    if (!monthAvailable(month, navYear)) return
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
    width: compact ? 'auto' : '100%',
    padding: compact ? '3px 6px' : '8px 12px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: compact ? 'flex-start' : 'space-between',
    gap: compact ? 5 : 8,
    whiteSpace: 'nowrap',
    ...style,
  }

  return (
    <div style={{ position: 'relative', width: compact ? 'fit-content' : '100%' }}>
      <button ref={triggerRef} type="button" onClick={() => setOpen(v => !v)} style={baseStyle}>
        <span>{value || 'Selecciona periodo'}</span>
        <Calendar size={compact ? 11 : 13} style={{ color: 'var(--c-text-3)', flexShrink: 0 }} />
      </button>

      {open && menuPos && createPortal(
        <div
          ref={menuRef}
          style={{
            position: 'fixed',
            top: menuPos.top,
            left: menuPos.left,
            zIndex: 10060,
            background: 'var(--c-surface)',
            border: '1px solid var(--c-border)',
            borderRadius: '12px',
            padding: '12px',
            width: '220px',
            boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
            <button
              type="button"
              onClick={goPrevYear}
              disabled={!canPrevYear}
              style={{
                background: 'var(--c-surface-2)',
                border: '1px solid var(--c-border)',
                borderRadius: '6px',
                padding: '4px 6px',
                cursor: canPrevYear ? 'pointer' : 'default',
                color: canPrevYear ? 'var(--c-text-2)' : 'var(--c-text-3)',
                display: 'flex',
                alignItems: 'center',
                opacity: canPrevYear ? 1 : 0.4,
              }}
            >
              <ChevronLeft size={13} />
            </button>
            <span style={{ fontFamily: 'Red Hat Display, sans-serif', fontWeight: 700, fontSize: '13px', color: 'var(--c-text-1)' }}>
              {navYear}
            </span>
            <button
              type="button"
              onClick={goNextYear}
              disabled={!canNextYear}
              style={{
                background: 'var(--c-surface-2)',
                border: '1px solid var(--c-border)',
                borderRadius: '6px',
                padding: '4px 6px',
                cursor: canNextYear ? 'pointer' : 'default',
                color: canNextYear ? 'var(--c-text-2)' : 'var(--c-text-3)',
                display: 'flex',
                alignItems: 'center',
                opacity: canNextYear ? 1 : 0.4,
              }}
            >
              <ChevronRight size={13} />
            </button>
          </div>

          {monthsInNavYear.length === 0 ? (
            <p style={{ margin: 0, fontSize: 12, color: 'var(--c-text-3)', textAlign: 'center', padding: '12px 4px' }}>
              Sin tipos de cambio en {navYear}
            </p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px' }}>
              {monthsInNavYear.map(({ label, i }) => {
                const isSelected = i === selectedMonth && navYear === selectedYear
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => select(i)}
                    style={{
                      padding: '7px 4px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: isSelected ? 700 : 500,
                      cursor: 'pointer',
                      border: isSelected ? '1px solid var(--c-accent)' : '1px solid transparent',
                      background: isSelected ? 'rgba(0,174,142,0.12)' : 'transparent',
                      color: isSelected ? 'var(--c-accent)' : 'var(--c-text-2)',
                      transition: 'all 0.1s',
                    }}
                    onMouseEnter={e => { if (!isSelected) (e.currentTarget as HTMLButtonElement).style.background = 'var(--c-surface-2)' }}
                    onMouseLeave={e => { if (!isSelected) (e.currentTarget as HTMLButtonElement).style.background = 'transparent' }}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          )}
        </div>,
        document.body,
      )}
    </div>
  )
}
