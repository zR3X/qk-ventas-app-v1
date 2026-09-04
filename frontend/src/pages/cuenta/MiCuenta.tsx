import { useEffect, useMemo, useState } from 'react'
import { Eye, EyeOff, KeyRound, UserCircle } from 'lucide-react'
import Layout from '../../components/Layout'
import PasswordStrengthMeter from '../../components/PasswordStrengthMeter'
import SuccessDialog from '../../components/SuccessDialog'
import ThemeToggle from '../../components/ThemeToggle'
import api from '../../services/api'
import { useAuthStore } from '../../stores/authStore'
import { evaluatePasswordStrength } from '../../utils/passwordStrength'

interface Perfil {
  id: number
  nombre: string
  email: string
  rol: string
  codigo_empleado?: string | null
  activo: boolean
}

const card: React.CSSProperties = {
  background: 'var(--c-surface)',
  border: '1px solid var(--c-border)',
  borderRadius: 12,
}

const labelStyle: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  color: 'var(--c-text-3)',
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  fontSize: 13,
  color: 'var(--c-text-1)',
  background: 'var(--c-surface-2)',
  border: '1px solid var(--c-border)',
  borderRadius: 8,
  padding: '9px 12px',
  outline: 'none',
}

function onFocus(e: React.FocusEvent<HTMLInputElement>) {
  e.target.style.borderColor = 'var(--c-accent)'
  e.target.style.boxShadow = '0 0 0 3px rgba(0,174,142,0.1)'
}

function onBlur(e: React.FocusEvent<HTMLInputElement>) {
  e.target.style.borderColor = 'var(--c-border)'
  e.target.style.boxShadow = 'none'
}

export default function MiCuenta() {
  const usuario = useAuthStore(s => s.usuario)
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ actual: '', nueva: '', confirmar: '' })
  const [show, setShow] = useState({ actual: false, nueva: false, confirmar: false })
  const [error, setError] = useState('')
  const [successOpen, setSuccessOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const strength = useMemo(() => evaluatePasswordStrength(form.nueva), [form.nueva])

  const canSubmit = useMemo(() => {
    if (saving) return false
    if (!form.actual || !form.nueva || !form.confirmar) return false
    if (!strength.checks.minLength) return false
    if (form.nueva !== form.confirmar) return false
    if (form.actual === form.nueva) return false
    return true
  }, [saving, form, strength.checks.minLength])

  useEffect(() => {
    api.get('/auth/me')
      .then(res => setPerfil(res.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const initials = (perfil?.nombre || usuario?.nombre || 'U')
    .split(' ')
    .slice(0, 2)
    .map(n => n[0])
    .join('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccessOpen(false)

    if (!strength.checks.minLength) {
      setError('La nueva contraseña debe tener al menos 6 caracteres')
      return
    }
    if (form.actual === form.nueva) {
      setError('La nueva contraseña debe ser diferente a la actual')
      return
    }
    if (form.nueva !== form.confirmar) {
      setError('La confirmación no coincide con la nueva contraseña')
      return
    }

    setSaving(true)
    try {
      await api.post('/auth/cambiar-contrasena', {
        password_actual: form.actual,
        password_nueva: form.nueva,
      })
      setForm({ actual: '', nueva: '', confirmar: '' })
      setSuccessOpen(true)
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(typeof detail === 'string' ? detail : 'No se pudo cambiar la contraseña')
    } finally {
      setSaving(false)
    }
  }

  const pageToolbar = (
    <div className="flex flex-wrap items-center gap-3 px-5 py-2.5">
      <div className="flex-shrink-0 min-w-[120px]">
        <p
          className="text-[15px] font-bold leading-tight"
          style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}
        >
          Mi cuenta
        </p>
        <p className="text-[11px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
          Perfil y seguridad
        </p>
      </div>
      <div className="flex-1 min-w-0" />
      <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
        <ThemeToggle />
      </div>
    </div>
  )

  return (
    <Layout hideNavbar toolbar={pageToolbar}>
      <div className="max-w-xl mx-auto w-full">
        <div className="space-y-4">
          <section className="p-5" style={card}>
            <div className="flex items-center gap-3 mb-4">
              <div
                className="w-11 h-11 rounded-full flex items-center justify-center text-white flex-shrink-0"
                style={{ background: 'var(--c-accent)', fontSize: 13, fontWeight: 700 }}
              >
                {initials}
              </div>
              <div className="min-w-0">
                <p className="text-[15px] font-semibold truncate" style={{ color: 'var(--c-text-1)' }}>
                  {loading ? '…' : perfil?.nombre || usuario?.nombre}
                </p>
                <p className="text-[12px] truncate capitalize" style={{ color: 'var(--c-text-3)' }}>
                  {(perfil?.rol || usuario?.rol || '').replace(/_/g, ' ')}
                </p>
              </div>
            </div>

            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="flex items-center gap-1.5 mb-1" style={labelStyle}>
                  <UserCircle size={12} /> Correo
                </dt>
                <dd className="text-[13px] truncate" style={{ color: 'var(--c-text-1)' }}>
                  {loading ? '…' : perfil?.email || '—'}
                </dd>
              </div>
              <div>
                <dt className="mb-1" style={labelStyle}>Código empleado</dt>
                <dd className="text-[13px] font-mono" style={{ color: 'var(--c-text-1)' }}>
                  {loading ? '…' : perfil?.codigo_empleado || '—'}
                </dd>
              </div>
            </dl>
          </section>

          <section className="p-5" style={card}>
            <div className="flex items-center gap-2 mb-1">
              <KeyRound size={16} style={{ color: 'var(--c-accent)' }} />
              <p className="text-[14px] font-bold" style={{ color: 'var(--c-text-1)' }}>
                Cambiar contraseña
              </p>
            </div>
            <p className="text-[12px] mb-4" style={{ color: 'var(--c-text-3)' }}>
              Usa una contraseña distinta a la actual. Te indicamos el nivel de seguridad mientras escribes.
            </p>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block mb-1.5" style={labelStyle}>Contraseña actual</label>
                <div className="relative">
                  <input
                    type={show.actual ? 'text' : 'password'}
                    value={form.actual}
                    onChange={e => setForm({ ...form, actual: e.target.value })}
                    style={{ ...inputStyle, paddingRight: 42 }}
                    autoComplete="current-password"
                    required
                    onFocus={onFocus}
                    onBlur={onBlur}
                  />
                  <button
                    type="button"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md"
                    style={{ border: 'none', background: 'transparent', color: 'var(--c-text-3)', cursor: 'pointer' }}
                    onClick={() => setShow(s => ({ ...s, actual: !s.actual }))}
                    aria-label={show.actual ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {show.actual ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block mb-1.5" style={labelStyle}>Nueva contraseña</label>
                <div className="relative">
                  <input
                    type={show.nueva ? 'text' : 'password'}
                    value={form.nueva}
                    onChange={e => setForm({ ...form, nueva: e.target.value })}
                    style={{ ...inputStyle, paddingRight: 42 }}
                    autoComplete="new-password"
                    placeholder="Mínimo 6 caracteres"
                    required
                    onFocus={onFocus}
                    onBlur={onBlur}
                  />
                  <button
                    type="button"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md"
                    style={{ border: 'none', background: 'transparent', color: 'var(--c-text-3)', cursor: 'pointer' }}
                    onClick={() => setShow(s => ({ ...s, nueva: !s.nueva }))}
                    aria-label={show.nueva ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {show.nueva ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <PasswordStrengthMeter password={form.nueva} />
              </div>

              <div>
                <label className="block mb-1.5" style={labelStyle}>Confirmar nueva contraseña</label>
                <div className="relative">
                  <input
                    type={show.confirmar ? 'text' : 'password'}
                    value={form.confirmar}
                    onChange={e => setForm({ ...form, confirmar: e.target.value })}
                    style={{
                      ...inputStyle,
                      paddingRight: 42,
                      borderColor: form.confirmar && form.nueva !== form.confirmar
                        ? 'var(--c-red)'
                        : form.confirmar && form.nueva === form.confirmar
                          ? 'var(--c-green)'
                          : 'var(--c-border)',
                    }}
                    autoComplete="new-password"
                    placeholder="Repite la nueva contraseña"
                    required
                    onFocus={onFocus}
                    onBlur={onBlur}
                  />
                  <button
                    type="button"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md"
                    style={{ border: 'none', background: 'transparent', color: 'var(--c-text-3)', cursor: 'pointer' }}
                    onClick={() => setShow(s => ({ ...s, confirmar: !s.confirmar }))}
                    aria-label={show.confirmar ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {show.confirmar ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <PasswordStrengthMeter
                  password={form.nueva}
                  confirm={form.confirmar}
                  showConfirm
                  variant="confirm"
                />
              </div>

              {error && (
                <div
                  className="text-[13px] px-3 py-2 rounded-lg"
                  style={{
                    background: 'rgba(242,79,79,0.1)',
                    border: '1px solid rgba(242,79,79,0.2)',
                    color: 'var(--c-red)',
                  }}
                  role="alert"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={!canSubmit}
                className="w-full sm:w-auto px-5 py-2.5 rounded-lg text-[13px] font-semibold text-white transition-opacity"
                style={{
                  background: canSubmit ? 'var(--c-accent)' : 'var(--c-text-3)',
                  boxShadow: canSubmit ? '0 3px 10px rgba(0,174,142,0.35)' : 'none',
                  border: 'none',
                  cursor: canSubmit ? 'pointer' : 'not-allowed',
                  opacity: canSubmit ? 1 : 0.65,
                }}
              >
                {saving ? 'Guardando…' : 'Actualizar contraseña'}
              </button>
            </form>
          </section>
        </div>
      </div>

      <SuccessDialog
        open={successOpen}
        title="¡Contraseña actualizada!"
        message="Tu contraseña se cambió correctamente. Ya puedes usarla en tu próximo inicio de sesión."
        confirmLabel="Entendido"
        onClose={() => setSuccessOpen(false)}
      />
    </Layout>
  )
}
