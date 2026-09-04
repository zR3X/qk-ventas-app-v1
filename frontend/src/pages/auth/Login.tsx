import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, Lock, Mail } from 'lucide-react'
import api from '../../services/api'
import { useAuthStore } from '../../stores/authStore'
import SuccessDialog from '../../components/SuccessDialog'

function homeForRole(rol?: string) {
  if (rol === 'actualizador_simulacion') return '/simulacion'
  return '/precios'
}

type Mode = 'login' | 'recovery'
type RecoveryStep = 1 | 2 | 3
type SlideDir = 'forward' | 'back'

const RECOVERY_STEPS = [
  { n: 1 as RecoveryStep, label: 'Correo', icon: Mail },
  { n: 2 as RecoveryStep, label: 'Código', icon: KeyRound },
  { n: 3 as RecoveryStep, label: 'Contraseña', icon: Lock },
]

const RECOVERY_COPY: Record<RecoveryStep, { title: string; hint: string }> = {
  1: {
    title: '¿Olvidaste tu contraseña?',
    hint: 'Indica tu correo o código de empleado y te enviaremos un código de verificación.',
  },
  2: {
    title: 'Revisa tu correo',
    hint: 'Ingresa el código alfanumérico que recibiste. Es de un solo uso y vence en 5 minutos.',
  },
  3: {
    title: 'Crea tu nueva contraseña',
    hint: 'Elige una contraseña segura. Al guardar, entrarás directamente al sistema.',
  },
}

export default function Login() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const token = useAuthStore(s => s.token)
  const usuario = useAuthStore(s => s.usuario)
  const setAuth = useAuthStore(s => s.setAuth)
  const [mode, setMode] = useState<Mode>('login')
  const [modeDir, setModeDir] = useState<SlideDir>('forward')
  const [recoveryStep, setRecoveryStep] = useState<RecoveryStep>(1)
  const [slideDir, setSlideDir] = useState<SlideDir>('forward')
  const [form, setForm] = useState({ email: '', password: '' })
  const [forgotEmail, setForgotEmail] = useState('')
  const [resetForm, setResetForm] = useState({ codigo: '', nueva: '', confirmar: '' })
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const [showReset, setShowReset] = useState({ nueva: false, confirmar: false })
  const [resetSuccess, setResetSuccess] = useState<{
    token: string
    user: { id: number; nombre: string; rol: string; codigo_empleado: string | null }
    path: string
  } | null>(null)

  if (token && !resetSuccess) {
    return <Navigate to={homeForRole(usuario?.rol)} replace />
  }

  const finishResetSuccess = () => {
    if (!resetSuccess) return
    setAuth(resetSuccess.token, resetSuccess.user)
    navigate(resetSuccess.path)
    setResetSuccess(null)
  }

  useEffect(() => {
    if (searchParams.get('recuperar') !== '1') return
    setModeDir('forward')
    setMode('recovery')
    setRecoveryStep(2)
    setSlideDir('forward')
    setError('')
    setInfo('Ingresa el código que recibiste en tu correo.')
  }, [searchParams])

  const goRecoveryStep = (step: RecoveryStep, dir: SlideDir) => {
    setSlideDir(dir)
    setRecoveryStep(step)
    setError('')
    if (step !== 2) setInfo('')
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    // Leer del DOM: el autofill del navegador puede llenar inputs sin disparar onChange
    const fd = new FormData(e.currentTarget)
    const email = String(fd.get('email') ?? form.email).trim()
    const password = String(fd.get('password') ?? form.password)
    if (email !== form.email || password !== form.password) {
      setForm({ email, password })
    }
    if (!email || !password) {
      setError('Ingresa usuario y contraseña')
      return
    }
    setLoading(true)
    setError('')
    setInfo('')
    try {
      const res = await api.post('/auth/login', { email, password })
      setAuth(res.data.access_token, {
        id: res.data.id,
        nombre: res.data.nombre,
        rol: res.data.rol,
        codigo_empleado: res.data.codigo_empleado ?? null,
      })
      navigate(homeForRole(res.data.rol))
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      if (status === 401) {
        setError(typeof detail === 'string' ? detail : 'Usuario o contraseña incorrectos')
      } else if (!status) {
        setError('No se pudo conectar con el servidor. Intenta de nuevo.')
      } else {
        setError(typeof detail === 'string' ? detail : 'No se pudo iniciar sesión. Intenta de nuevo.')
      }
    } finally {
      setLoading(false)
    }
  }

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    setInfo('')
    try {
      const res = await api.post('/auth/olvide-contrasena', { email: forgotEmail.trim() })
      setInfo(res.data?.mensaje || 'Si la cuenta existe, recibirás un código en tu correo.')
      setResetForm(s => ({ ...s, codigo: '', nueva: '', confirmar: '' }))
      goRecoveryStep(2, 'forward')
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(typeof detail === 'string' ? detail : 'No se pudo procesar la solicitud.')
    } finally {
      setLoading(false)
    }
  }

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setInfo('')

    if (resetForm.nueva.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres')
      return
    }
    if (resetForm.nueva !== resetForm.confirmar) {
      setError('La confirmación no coincide con la nueva contraseña')
      return
    }

    setLoading(true)
    try {
      const res = await api.post('/auth/restablecer-contrasena', {
        email: forgotEmail.trim(),
        codigo: resetForm.codigo.trim(),
        password_nueva: resetForm.nueva,
      })
      setResetSuccess({
        token: res.data.access_token,
        user: {
          id: res.data.id,
          nombre: res.data.nombre,
          rol: res.data.rol,
          codigo_empleado: res.data.codigo_empleado ?? null,
        },
        path: homeForRole(res.data.rol),
      })
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(typeof detail === 'string' ? detail : 'No se pudo restablecer la contraseña')
    } finally {
      setLoading(false)
    }
  }

  const goForgot = () => {
    setModeDir('forward')
    setMode('recovery')
    setRecoveryStep(1)
    setSlideDir('forward')
    setForgotEmail(form.email)
    setResetForm({ codigo: '', nueva: '', confirmar: '' })
    setError('')
    setInfo('')
  }

  const goLogin = () => {
    setModeDir('back')
    setMode('login')
    setRecoveryStep(1)
    setError('')
    setInfo('')
  }

  const recoveryCopy = RECOVERY_COPY[recoveryStep]

  return (
    <div className="login-page">
      <div className="login-shell login-reveal">
        <aside className="login-visual">
          <div className="login-visual-media">
            <img
              src="/login-hero.png"
              alt=""
              width={1024}
              height={768}
              className="login-visual-img"
            />
          </div>
          <div className="login-visual-copy">
            <p className="login-visual-eyebrow">QUIMI-KAO · Ventas Precios</p>
            <h1>
              {mode === 'recovery' ? (
                <>Recupera tu <span>acceso</span></>
              ) : (
                <>Gestión de precios <span>inteligente</span></>
              )}
            </h1>
            <p className="login-visual-lede login-visual-lede-dynamic" key={mode === 'recovery' ? recoveryStep : 'login'}>
              {mode === 'recovery'
                ? recoveryCopy.hint
                : 'Simula, aprueba y publica precios de venta en un solo lugar.'}
            </p>
          </div>
        </aside>

        <main className="login-form-side">
          <p className="login-secure">Acceso seguro QUIMI-KAO</p>

          <div className="login-brand-static">
            <img
              src="/logo-kao.png"
              alt="KAO"
              className="login-form-logo"
              width={283}
              height={79}
            />
            <p className="login-form-product">Ventas Precios</p>
          </div>

          <div className="login-form-body">
            <div key={mode} className={`login-mode-stage dir-${modeDir}`}>
            {mode === 'login' ? (
              <form onSubmit={handleSubmit} className="login-form" noValidate>
                <header className="login-form-header">
                  <h2 className="login-form-title">Iniciar sesión</h2>
                  <p className="login-form-subtitle">
                    Usa tu correo corporativo o código de empleado.
                  </p>
                </header>

                <div className="login-field">
                  <label htmlFor="login-email">Correo o código de empleado</label>
                  <input
                    id="login-email"
                    type="text"
                    name="email"
                    autoComplete="username"
                    autoFocus
                    value={form.email}
                    onChange={e => setForm({ ...form, email: e.target.value })}
                    placeholder="ej. juan@kao.com o 00000001"
                    required
                  />
                </div>

                <div className="login-field">
                  <label htmlFor="login-password">Contraseña</label>
                  <div className="login-pass-wrap">
                    <input
                      id="login-password"
                      type={showPass ? 'text' : 'password'}
                      name="password"
                      autoComplete="current-password"
                      value={form.password}
                      onChange={e => setForm({ ...form, password: e.target.value })}
                      placeholder="Tu contraseña"
                      required
                    />
                    <button
                      type="button"
                      className="login-pass-toggle"
                      onClick={() => setShowPass(v => !v)}
                      aria-label={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    >
                      {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <div className="login-field-footer">
                    <button type="button" className="login-forgot-link" onClick={goForgot}>
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="login-error" role="alert">{error}</div>
                )}

                <div className="login-actions">
                  <button type="submit" className="login-submit login-submit-full" disabled={loading}>
                    {loading ? 'Entrando…' : (
                      <>Ingresar<ArrowRight size={15} strokeWidth={2.25} /></>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <div className="login-recovery">
                <button type="button" className="login-back" onClick={goLogin}>
                  <ArrowLeft size={14} strokeWidth={2.25} />
                  Volver al inicio de sesión
                </button>

                <nav className="login-recovery-steps" aria-label="Pasos de recuperación">
                  {RECOVERY_STEPS.map(({ n, label, icon: Icon }) => {
                    const done = recoveryStep > n
                    const active = recoveryStep === n
                    return (
                      <div
                        key={n}
                        className={`login-recovery-step ${active ? 'active' : ''} ${done ? 'done' : ''}`}
                      >
                        <span className="login-recovery-step-icon">
                          {done ? '✓' : <Icon size={13} strokeWidth={2.25} />}
                        </span>
                        <span className="login-recovery-step-label">{label}</span>
                      </div>
                    )
                  })}
                </nav>

                <div className="login-recovery-viewport">
                  <div
                    className={`login-recovery-track step-${recoveryStep} dir-${slideDir}`}
                    style={{ transform: `translateX(-${((recoveryStep - 1) * 100) / RECOVERY_STEPS.length}%)` }}
                  >
                    <form onSubmit={handleForgot} className="login-recovery-panel login-form" noValidate>
                      <h2 className="login-forgot-title">{RECOVERY_COPY[1].title}</h2>
                      <p className="login-forgot-hint">{RECOVERY_COPY[1].hint}</p>
                      <div className="login-field">
                        <label htmlFor="forgot-email">Correo / código</label>
                        <input
                          id="forgot-email"
                          type="text"
                          autoComplete="username"
                          autoFocus={recoveryStep === 1}
                          value={forgotEmail}
                          onChange={e => setForgotEmail(e.target.value)}
                          placeholder="tu@kao.com o 00000001"
                          required
                        />
                      </div>
                      {error && recoveryStep === 1 && (
                        <div className="login-error" role="alert">{error}</div>
                      )}
                      <div className="login-actions login-actions-split">
                        <button type="submit" className="login-submit" disabled={loading || !forgotEmail.trim()}>
                          {loading ? 'Enviando…' : 'Enviar código'}
                          {!loading && <ArrowRight size={15} strokeWidth={2.25} />}
                        </button>
                        {forgotEmail.trim() && (
                          <button
                            type="button"
                            className="login-secondary"
                            onClick={() => goRecoveryStep(2, 'forward')}
                          >
                            Ya tengo el código
                          </button>
                        )}
                      </div>
                    </form>

                    <div className="login-recovery-panel login-form">
                      <h2 className="login-forgot-title">{RECOVERY_COPY[2].title}</h2>
                      <p className="login-forgot-hint">
                        Código enviado a <strong>{forgotEmail || 'tu correo'}</strong>
                      </p>
                      {info && (
                        <div className="login-info" role="status">{info}</div>
                      )}
                      <div className="login-field">
                        <label htmlFor="reset-codigo">Código del correo</label>
                        <input
                          id="reset-codigo"
                          type="text"
                          autoComplete="one-time-code"
                          autoFocus={recoveryStep === 2}
                          value={resetForm.codigo}
                          onChange={e => setResetForm({
                            ...resetForm,
                            codigo: e.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10),
                          })}
                          placeholder="Ej. u1JeMj6Zpc"
                          maxLength={10}
                          className="login-code-input"
                        />
                      </div>
                      {error && recoveryStep === 2 && (
                        <div className="login-error" role="alert">{error}</div>
                      )}
                      <div className="login-actions login-actions-split">
                        <button
                          type="button"
                          className="login-submit"
                          disabled={resetForm.codigo.length < 6}
                          onClick={() => goRecoveryStep(3, 'forward')}
                        >
                          Continuar
                          <ArrowRight size={15} strokeWidth={2.25} />
                        </button>
                        <button
                          type="button"
                          className="login-secondary"
                          onClick={() => goRecoveryStep(1, 'back')}
                        >
                          Reenviar código
                        </button>
                      </div>
                    </div>

                    <form onSubmit={handleReset} className="login-recovery-panel login-form" noValidate>
                      <h2 className="login-forgot-title">{RECOVERY_COPY[3].title}</h2>
                      <p className="login-forgot-hint">{RECOVERY_COPY[3].hint}</p>

                      <div className="login-recovery-summary">
                        <span>{forgotEmail}</span>
                        <span className="login-recovery-summary-sep">·</span>
                        <span className="login-recovery-code-tag">{resetForm.codigo}</span>
                      </div>

                      <div className="login-field">
                        <label htmlFor="reset-nueva">Nueva contraseña</label>
                        <div className="login-pass-wrap">
                          <input
                            id="reset-nueva"
                            type={showReset.nueva ? 'text' : 'password'}
                            autoComplete="new-password"
                            autoFocus={recoveryStep === 3}
                            value={resetForm.nueva}
                            onChange={e => setResetForm({ ...resetForm, nueva: e.target.value })}
                            placeholder="Mínimo 6 caracteres"
                            required
                          />
                          <button
                            type="button"
                            className="login-pass-toggle"
                            onClick={() => setShowReset(s => ({ ...s, nueva: !s.nueva }))}
                            aria-label={showReset.nueva ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                          >
                            {showReset.nueva ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                      </div>

                      <div className="login-field">
                        <label htmlFor="reset-confirmar">Confirmar contraseña</label>
                        <div className="login-pass-wrap">
                          <input
                            id="reset-confirmar"
                            type={showReset.confirmar ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={resetForm.confirmar}
                            onChange={e => setResetForm({ ...resetForm, confirmar: e.target.value })}
                            placeholder="Repite la contraseña"
                            required
                          />
                          <button
                            type="button"
                            className="login-pass-toggle"
                            onClick={() => setShowReset(s => ({ ...s, confirmar: !s.confirmar }))}
                            aria-label={showReset.confirmar ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                          >
                            {showReset.confirmar ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                      </div>

                      {error && recoveryStep === 3 && (
                        <div className="login-error" role="alert">{error}</div>
                      )}

                      <div className="login-actions login-actions-split">
                        <button
                          type="submit"
                          className="login-submit"
                          disabled={loading || !resetForm.nueva || resetForm.codigo.length < 6}
                        >
                          {loading ? 'Guardando…' : 'Restablecer e ingresar'}
                        </button>
                        <button
                          type="button"
                          className="login-secondary"
                          onClick={() => goRecoveryStep(2, 'back')}
                        >
                          Corregir código
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            )}
            </div>
          </div>

          <p className="login-copyright">
            © {new Date().getFullYear()} QUIMI-KAO · Sistema de precios
          </p>
        </main>
      </div>

      <SuccessDialog
        open={!!resetSuccess}
        title="¡Contraseña restablecida!"
        message="Tu contraseña se actualizó correctamente. En un momento entrarás al sistema."
        confirmLabel="Ingresar"
        autoCloseMs={2800}
        onClose={finishResetSuccess}
      />
    </div>
  )
}
