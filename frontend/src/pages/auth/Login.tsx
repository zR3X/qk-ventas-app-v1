import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TrendingUp, ArrowRight, BarChart3, Shield, GitBranch, CheckCircle2 } from 'lucide-react'
import api from '../../services/api'
import { useAuthStore } from '../../stores/authStore'

export default function Login() {
  const navigate  = useNavigate()
  const setAuth   = useAuthStore((s) => s.setAuth)
  const [form, setForm]     = useState({ email: '', password: '' })
  const [error, setError]   = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError('')
    try {
      const res = await api.post('/auth/login', form)
      setAuth(res.data.access_token, { id: res.data.id, nombre: res.data.nombre, rol: res.data.rol })
      navigate('/dashboard')
    } catch { setError('Email o contraseña incorrectos') } finally { setLoading(false) }
  }

  const features = [
    { icon: BarChart3, label: 'Simulación de precios',  desc: 'Calcula precios exworks en 4 monedas en tiempo real' },
    { icon: GitBranch, label: 'Flujo de aprobación',    desc: 'Borrador → Pendiente → Aprobado → Publicado' },
    { icon: Shield,    label: 'Auditoría completa',     desc: 'Registro histórico de todos los cambios' },
  ]

  return (
    <div className="min-h-screen flex" style={{ background: 'var(--c-bg)', position: 'relative' }}>

      {/* Cross pattern background */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          zIndex: 0,
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='32' height='32' viewBox='0 0 32 32' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M15 13h2v6h-2zM13 15h6v2h-6z' fill='%23000' fill-opacity='0.045'/%3E%3C/svg%3E")`,
          backgroundRepeat: 'repeat',
        }}
      />

      {/* Left panel */}
      <div
        className="hidden lg:flex flex-col justify-between w-[420px] flex-shrink-0 p-10 relative overflow-hidden"
        style={{ position: 'relative', zIndex: 1 }}
        style={{ background: 'linear-gradient(160deg, #1a1740 0%, #2d1e6e 60%, #1e1b4b 100%)' }}
      >
        {/* Geometric decoration */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: `radial-gradient(circle at 80% 20%, rgba(165,180,252,0.12) 0%, transparent 50%),
                              radial-gradient(circle at 20% 80%, rgba(99,102,241,0.1) 0%, transparent 50%)`,
          }}
        />
        {/* Grid pattern overlay */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: `linear-gradient(rgba(165,180,252,0.04) 1px, transparent 1px),
                              linear-gradient(90deg, rgba(165,180,252,0.04) 1px, transparent 1px)`,
            backgroundSize: '40px 40px',
          }}
        />

        {/* Logo */}
        <div className="flex items-center gap-3 relative z-10">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: 'rgba(165,180,252,0.12)', border: '1px solid rgba(165,180,252,0.2)' }}
          >
            <TrendingUp size={18} color="#a5b4fc" />
          </div>
          <div>
            <p
              className="text-white font-bold text-[14px]"
              style={{ fontFamily: 'Red Hat Display, sans-serif', letterSpacing: '-0.01em' }}
            >
              Ventas Precios
            </p>
            <p className="text-[11px]" style={{ color: 'rgba(255,255,255,0.35)' }}>KAO Corporation</p>
          </div>
        </div>

        {/* Hero copy */}
        <div className="relative z-10">
          <p
            className="text-4xl font-bold text-white leading-tight mb-4"
            style={{ fontFamily: 'Red Hat Display, sans-serif', letterSpacing: '-0.03em' }}
          >
            Gestión de<br />precios<br />
            <span style={{ color: 'rgba(165,180,252,0.8)' }}>inteligente</span>
          </p>
          <p className="text-[13px] leading-relaxed" style={{ color: 'rgba(255,255,255,0.5)' }}>
            Plataforma centralizada para la simulación, aprobación y publicación de precios de venta.
          </p>
        </div>

        {/* Features */}
        <div className="space-y-2.5 relative z-10">
          {features.map(f => (
            <div
              key={f.label}
              className="flex items-start gap-3 p-3.5 rounded-xl"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}
            >
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
                style={{ background: 'rgba(165,180,252,0.12)' }}
              >
                <f.icon size={13} color="#a5b4fc" />
              </div>
              <div>
                <p className="text-[12px] font-semibold text-white">{f.label}</p>
                <p className="text-[11px] mt-0.5" style={{ color: 'rgba(255,255,255,0.45)' }}>{f.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right — form */}
      <div className="flex-1 flex items-center justify-center p-8" style={{ position: 'relative', zIndex: 1 }}>
        <div className="w-full max-w-[340px]">

          {/* Mobile logo */}
          <div className="flex items-center gap-3 mb-10 lg:hidden justify-center">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: 'linear-gradient(135deg, #4f46e5, #818cf8)' }}
            >
              <TrendingUp size={18} color="white" />
            </div>
            <p
              className="text-[15px] font-bold"
              style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)' }}
            >
              Ventas Precios
            </p>
          </div>

          <div className="mb-8">
            <h2
              className="text-2xl font-bold mb-2"
              style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.02em' }}
            >
              Bienvenido
            </h2>
            <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>
              Ingresa tus credenciales para continuar
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                className="block text-[11px] font-bold uppercase tracking-widest mb-2"
                style={{ color: 'var(--c-text-3)' }}
              >
                Correo electrónico
              </label>
              <input
                type="email"
                value={form.email}
                onChange={e => setForm({ ...form, email: e.target.value })}
                placeholder="tu@kao.com"
                required
                className="w-full text-[13px] rounded-xl transition-all"
                style={{
                  background: 'var(--c-surface)',
                  border: '1.5px solid var(--c-border)',
                  color: 'var(--c-text-1)',
                  padding: '11px 14px',
                }}
                onFocus={e => {
                  ;(e.target as HTMLInputElement).style.borderColor = 'var(--c-accent)'
                  ;(e.target as HTMLInputElement).style.boxShadow = '0 0 0 3px rgba(99,102,241,0.1)'
                }}
                onBlur={e => {
                  ;(e.target as HTMLInputElement).style.borderColor = 'var(--c-border)'
                  ;(e.target as HTMLInputElement).style.boxShadow = 'none'
                }}
              />
            </div>

            <div>
              <label
                className="block text-[11px] font-bold uppercase tracking-widest mb-2"
                style={{ color: 'var(--c-text-3)' }}
              >
                Contraseña
              </label>
              <input
                type="password"
                value={form.password}
                onChange={e => setForm({ ...form, password: e.target.value })}
                placeholder="••••••••"
                required
                className="w-full text-[13px] rounded-xl transition-all"
                style={{
                  background: 'var(--c-surface)',
                  border: '1.5px solid var(--c-border)',
                  color: 'var(--c-text-1)',
                  padding: '11px 14px',
                }}
                onFocus={e => {
                  ;(e.target as HTMLInputElement).style.borderColor = 'var(--c-accent)'
                  ;(e.target as HTMLInputElement).style.boxShadow = '0 0 0 3px rgba(99,102,241,0.1)'
                }}
                onBlur={e => {
                  ;(e.target as HTMLInputElement).style.borderColor = 'var(--c-border)'
                  ;(e.target as HTMLInputElement).style.boxShadow = 'none'
                }}
              />
            </div>

            {error && (
              <div
                className="flex items-center gap-2 px-4 py-3 rounded-xl text-[13px]"
                style={{
                  background: 'rgba(220,38,38,0.06)',
                  border: '1px solid rgba(220,38,38,0.18)',
                  color: 'var(--c-red)',
                }}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current flex-shrink-0" />
                {error}
              </div>
            )}

            {!error && form.email && form.password && (
              <div
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-[12px]"
                style={{
                  background: 'rgba(22,163,74,0.06)',
                  border: '1px solid rgba(22,163,74,0.15)',
                  color: '#15803d',
                }}
              >
                <CheckCircle2 size={13} />
                <span>Credenciales listas</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 text-[13px] font-semibold rounded-xl text-white transition-all mt-2"
              style={{
                background: loading ? 'var(--c-border-2)' : 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                opacity: loading ? 0.7 : 1,
                boxShadow: loading ? 'none' : '0 4px 14px rgba(79,70,229,0.4)',
                cursor: loading ? 'not-allowed' : 'pointer',
                border: 'none',
              }}
            >
              {loading
                ? 'Iniciando sesión…'
                : <><span>Iniciar sesión</span><ArrowRight size={15} /></>
              }
            </button>
          </form>

          <p className="text-center text-[11px] mt-8" style={{ color: 'var(--c-text-3)' }}>
            Ventas Precios · KAO Corporation
          </p>
        </div>
      </div>
    </div>
  )
}
