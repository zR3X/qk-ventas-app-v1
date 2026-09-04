import { Check, X } from 'lucide-react'
import {
  evaluatePasswordStrength,
  PASSWORD_REQUIREMENTS,
  type PasswordStrength,
} from '../utils/passwordStrength'

interface PasswordStrengthMeterProps {
  password: string
  confirm?: string
  showConfirm?: boolean
  variant?: 'full' | 'confirm'
}

export default function PasswordStrengthMeter({
  password,
  confirm = '',
  showConfirm = false,
  variant = 'full',
}: PasswordStrengthMeterProps) {
  if (variant === 'confirm') {
    if (!showConfirm || !confirm) return null
    const confirmMatch = password === confirm
    return (
      <p
        className="mt-2 text-[11px] font-medium flex items-center gap-1.5"
        style={{ color: confirmMatch ? 'var(--c-green)' : 'var(--c-red)' }}
      >
        {confirmMatch ? <Check size={12} /> : <X size={12} />}
        {confirmMatch ? 'Las contraseñas coinciden' : 'Las contraseñas no coinciden'}
      </p>
    )
  }

  if (!password) return null

  const strength: PasswordStrength = evaluatePasswordStrength(password)

  return (
    <div className="mt-2 space-y-2.5">
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-semibold" style={{ color: 'var(--c-text-3)' }}>
            Nivel de seguridad
          </span>
          <span className="text-[11px] font-bold" style={{ color: strength.color }}>
            {strength.label}
          </span>
        </div>
        <div className="flex gap-1">
          {[0, 1, 2, 3].map(i => (
            <div
              key={i}
              className="h-1 flex-1 rounded-full transition-colors duration-200"
              style={{
                background: i <= strength.score ? strength.color : 'var(--c-border)',
              }}
            />
          ))}
        </div>
      </div>

      <ul className="grid gap-1 sm:grid-cols-2">
        {PASSWORD_REQUIREMENTS.map(({ key, label }) => {
          const ok = strength.checks[key]
          return (
            <li key={key} className="flex items-center gap-1.5 text-[11px]">
              {ok ? (
                <Check size={12} style={{ color: 'var(--c-green)', flexShrink: 0 }} />
              ) : (
                <X size={12} style={{ color: 'var(--c-text-3)', flexShrink: 0, opacity: 0.5 }} />
              )}
              <span style={{ color: ok ? 'var(--c-text-2)' : 'var(--c-text-3)' }}>{label}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
