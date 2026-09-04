export interface PasswordChecks {
  minLength: boolean
  length8: boolean
  upper: boolean
  lower: boolean
  number: boolean
  special: boolean
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4
  label: string
  color: string
  checks: PasswordChecks
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  const checks: PasswordChecks = {
    minLength: password.length >= 6,
    length8: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  }

  let points = 0
  if (checks.minLength) points++
  if (checks.length8) points++
  if (checks.upper && checks.lower) points++
  if (checks.number) points++
  if (checks.special) points++

  const score = Math.min(4, Math.max(0, points - 1)) as 0 | 1 | 2 | 3 | 4

  const meta: Record<number, { label: string; color: string }> = {
    0: { label: 'Muy débil', color: '#ef4444' },
    1: { label: 'Débil', color: '#f97316' },
    2: { label: 'Regular', color: '#eab308' },
    3: { label: 'Buena', color: '#22c55e' },
    4: { label: 'Fuerte', color: '#00ae8e' },
  }

  return { score, ...meta[score], checks }
}

export const PASSWORD_REQUIREMENTS: { key: keyof PasswordChecks; label: string }[] = [
  { key: 'minLength', label: 'Al menos 6 caracteres' },
  { key: 'length8', label: '8 caracteres o más' },
  { key: 'upper', label: 'Una mayúscula' },
  { key: 'lower', label: 'Una minúscula' },
  { key: 'number', label: 'Un número' },
  { key: 'special', label: 'Un carácter especial' },
]
