import { useEffect, useState } from 'react'
import { Plus, Pencil, UserX, X } from 'lucide-react'
import Layout from '../../components/Layout'
import api from '../../services/api'

interface Usuario { id: number; nombre: string; email: string; rol: string; activo: boolean; codigo_empleado: string | null }

const rolMeta: Record<string, { label: string; fg: string; bg: string }> = {
  administrador:           { label: 'Administrador',   fg: '#4f46e5', bg: 'rgba(79,70,229,0.08)'  },
  vendedor:                { label: 'Vendedor',         fg: '#059669', bg: 'rgba(5,150,105,0.08)'   },
  actualizador_precio:     { label: 'Act. Precio',      fg: '#d97706', bg: 'rgba(217,119,6,0.08)'   },
  actualizador_simulacion: { label: 'Act. Simulación',  fg: '#2563eb', bg: 'rgba(37,99,235,0.08)'   },
}

export default function Usuarios() {
  const [usuarios, setUsuarios]   = useState<Usuario[]>([])
  const [loading, setLoading]     = useState(true)
  const [showForm, setShowForm]   = useState(false)
  const [editando, setEditando]   = useState<Usuario | null>(null)
  const [form, setForm]           = useState({ nombre: '', email: '', password: '', rol: 'vendedor', codigo_empleado: '' })
  const [saving, setSaving]       = useState(false)
  const [error, setError]         = useState('')
  const [hoveredId, setHoveredId] = useState<number | null>(null)

  const card: React.CSSProperties = {
    background: 'var(--c-surface)', border: '1px solid var(--c-border)',
    boxShadow: 'var(--c-card-shadow)', borderRadius: 12,
  }
  const inputStyle: React.CSSProperties = {
    background: 'var(--c-surface-2)', border: '1.5px solid var(--c-border)',
    color: 'var(--c-text-1)', borderRadius: 8, fontSize: 13,
    outline: 'none', width: '100%', padding: '8px 11px', transition: 'border-color 0.15s, box-shadow 0.15s',
  }
  const labelStyle: React.CSSProperties = {
    fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-3)',
    fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em',
  }
  const thStyle: React.CSSProperties = {
    fontFamily: 'Assistant, sans-serif', color: 'var(--c-text-3)',
    background: 'var(--c-surface-2)', borderBottom: '1px solid var(--c-border)',
    textAlign: 'left', padding: '10px 14px', fontSize: 11, fontWeight: 700,
    textTransform: 'uppercase', letterSpacing: '0.07em', whiteSpace: 'nowrap',
  }

  const onFocus = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
    e.target.style.borderColor = 'var(--c-accent)'
    e.target.style.boxShadow   = '0 0 0 3px rgba(99,102,241,0.1)'
  }
  const onBlur = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
    e.target.style.borderColor = 'var(--c-border)'
    e.target.style.boxShadow   = 'none'
  }

  const cargar = async () => {
    try { const res = await api.get('/auth/usuarios'); setUsuarios(res.data) }
    catch { /* silenciado */ } finally { setLoading(false) }
  }

  useEffect(() => { cargar() }, [])

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault(); setSaving(true); setError('')
    try {
      if (editando) {
        await api.put(`/auth/usuarios/${editando.id}`, {
          nombre: form.nombre, email: form.email, rol: form.rol,
          codigo_empleado: form.codigo_empleado || null,
          ...(form.password ? { password: form.password } : {})
        })
      } else {
        await api.post('/auth/usuarios', {
          nombre: form.nombre, email: form.email, password: form.password,
          rol: form.rol, codigo_empleado: form.codigo_empleado || null
        })
      }
      cerrarForm(); cargar()
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } } }
      setError(e.response?.data?.detail || 'Error al guardar')
    } finally { setSaving(false) }
  }

  const cerrarForm = () => {
    setShowForm(false); setEditando(null)
    setForm({ nombre: '', email: '', password: '', rol: 'vendedor', codigo_empleado: '' })
    setError('')
  }

  const handleEditar = (u: Usuario) => {
    setEditando(u)
    setForm({ nombre: u.nombre, email: u.email, password: '', rol: u.rol, codigo_empleado: u.codigo_empleado || '' })
    setShowForm(true)
  }

  const handleDesactivar = async (id: number) => {
    if (!confirm('¿Desactivar este usuario?')) return
    try { await api.delete(`/auth/usuarios/${id}`); cargar() } catch { /* silenciado */ }
  }

  const chip = (fg: string, bg: string, label: string) => (
    <span className="inline-flex items-center text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider"
      style={{ background: bg, color: fg }}>
      {label}
    </span>
  )

  const navbarActions = (
    <button
      onClick={() => { cerrarForm(); setShowForm(true) }}
      className="flex items-center gap-2 px-4 py-2 text-[13px] font-semibold rounded-lg text-white"
      style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)', boxShadow: '0 3px 10px rgba(79,70,229,0.35)', border: 'none', cursor: 'pointer' }}
    >
      <Plus size={14} /> Nuevo usuario
    </button>
  )

  return (
    <Layout actions={navbarActions}>
      <div className="flex gap-5 items-start">
        {/* ── Table ─────────────────────────────────────────── */}
        <div className="flex-1 min-w-0 overflow-hidden" style={card}>
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>Cargando…</p>
            </div>
          ) : usuarios.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>Sin usuarios registrados</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm" style={{ tableLayout: 'fixed' }}>
                <colgroup>
                  <col style={{ width: '25%' }} />
                  <col style={{ width: showForm ? '35%' : '30%' }} />
                  {!showForm && <col style={{ width: '12%' }} />}
                  <col style={{ width: showForm ? '24%' : '16%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: 72 }} />
                </colgroup>
                <thead>
                  <tr>
                    <th style={thStyle}>Nombre</th>
                    <th style={thStyle}>Email</th>
                    {!showForm && <th style={thStyle}>Código</th>}
                    <th style={thStyle}>Rol</th>
                    <th style={thStyle}>Estado</th>
                    <th style={thStyle} />
                  </tr>
                </thead>
                <tbody>
                  {usuarios.map((u, idx) => {
                    const rm  = rolMeta[u.rol] ?? { label: u.rol, fg: 'var(--c-text-2)', bg: 'var(--c-surface-2)' }
                    const hov = hoveredId === u.id
                    const isEditing = editando?.id === u.id
                    return (
                      <tr
                        key={u.id}
                        style={{
                          borderBottom: '1px solid var(--c-row-border)',
                          background: isEditing
                            ? 'rgba(79,70,229,0.04)'
                            : hov ? 'var(--c-row-hover)'
                            : idx % 2 === 1 ? 'var(--c-surface-2)' : 'transparent',
                        }}
                        onMouseEnter={() => setHoveredId(u.id)}
                        onMouseLeave={() => setHoveredId(null)}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div
                              className="w-7 h-7 rounded-full flex items-center justify-center text-white flex-shrink-0"
                              style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)', fontSize: 10, fontWeight: 700 }}
                            >
                              {u.nombre.split(' ').slice(0, 2).map(n => n[0]).join('')}
                            </div>
                            <span className="text-[12px] font-semibold" style={{ color: 'var(--c-text-1)' }}>{u.nombre}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[12px]" style={{ color: 'var(--c-text-2)' }}>{u.email}</td>
                        {!showForm && (
                          <td className="px-4 py-3 text-[11px] font-mono" style={{ color: 'var(--c-text-3)' }}>
                            {u.codigo_empleado || '—'}
                          </td>
                        )}
                        <td className="px-4 py-3">{chip(rm.fg, rm.bg, rm.label)}</td>
                        <td className="px-4 py-3">
                          {u.activo
                            ? chip('#15803d', 'rgba(22,163,74,0.09)', 'Activo')
                            : chip('#b91c1c', 'rgba(220,38,38,0.08)', 'Inactivo')
                          }
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-0.5">
                            <button
                              onClick={() => handleEditar(u)}
                              className="p-1.5 rounded-lg transition-all"
                              style={{ color: isEditing ? 'var(--c-accent)' : 'var(--c-text-3)', background: isEditing ? 'rgba(79,70,229,0.08)' : 'transparent', border: 'none', cursor: 'pointer' }}
                              onMouseEnter={e => { if (!isEditing) { (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-accent)'; (e.currentTarget as HTMLButtonElement).style.background = 'rgba(79,70,229,0.08)' }}}
                              onMouseLeave={e => { if (!isEditing) { (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-3)'; (e.currentTarget as HTMLButtonElement).style.background = 'transparent' }}}
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              onClick={() => handleDesactivar(u.id)}
                              className="p-1.5 rounded-lg transition-all"
                              style={{ color: 'var(--c-text-3)', background: 'transparent', border: 'none', cursor: 'pointer' }}
                              onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-red)'; (e.currentTarget as HTMLButtonElement).style.background = 'rgba(220,38,38,0.08)' }}
                              onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-3)'; (e.currentTarget as HTMLButtonElement).style.background = 'transparent' }}
                            >
                              <UserX size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── Form panel ────────────────────────────────────── */}
        {showForm && (
          <div className="flex-shrink-0 p-5" style={{ ...card, width: 360 }}>
            {/* Header */}
            <div className="flex items-center justify-between mb-5" style={{ borderBottom: '1px solid var(--c-border)', paddingBottom: 12 }}>
              <p
                className="text-[13px] font-bold"
                style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}
              >
                {editando ? 'Editar usuario' : 'Nuevo usuario'}
              </p>
              <button
                onClick={cerrarForm}
                className="w-6 h-6 flex items-center justify-center rounded-md transition-colors"
                style={{ color: 'var(--c-text-3)', background: 'transparent', border: 'none', cursor: 'pointer' }}
                onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-1)'}
                onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-3)'}
              >
                <X size={14} />
              </button>
            </div>

            {editando && (
              <div
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg mb-4"
                style={{ background: 'var(--c-surface-2)', border: '1px solid var(--c-border)' }}
              >
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center text-white flex-shrink-0"
                  style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)', fontSize: 10, fontWeight: 700 }}
                >
                  {editando.nombre.split(' ').slice(0, 2).map(n => n[0]).join('')}
                </div>
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold truncate" style={{ color: 'var(--c-text-1)' }}>{editando.nombre}</p>
                  <p className="text-[10px] truncate" style={{ color: 'var(--c-text-3)' }}>{editando.email}</p>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block mb-1.5" style={labelStyle}>Nombre completo</label>
                <input
                  value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })}
                  style={inputStyle} required placeholder="Juan García"
                  onFocus={onFocus} onBlur={onBlur}
                />
              </div>
              <div>
                <label className="block mb-1.5" style={labelStyle}>Correo electrónico</label>
                <input
                  type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}
                  style={inputStyle} required placeholder="juan@kao.com"
                  onFocus={onFocus} onBlur={onBlur}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1.5" style={labelStyle}>Rol</label>
                  <select value={form.rol} onChange={e => setForm({ ...form, rol: e.target.value })} style={inputStyle}
                    onFocus={onFocus} onBlur={onBlur}>
                    <option value="vendedor">Vendedor</option>
                    <option value="administrador">Administrador</option>
                    <option value="actualizador_precio">Act. Precio</option>
                    <option value="actualizador_simulacion">Act. Simulación</option>
                  </select>
                </div>
                <div>
                  <label className="block mb-1.5" style={labelStyle}>Código</label>
                  <input
                    value={form.codigo_empleado} onChange={e => setForm({ ...form, codigo_empleado: e.target.value })}
                    style={inputStyle} placeholder="51000001"
                    onFocus={onFocus} onBlur={onBlur}
                  />
                </div>
              </div>
              <div>
                <label className="block mb-1.5" style={labelStyle}>
                  Contraseña
                  {editando && (
                    <span className="normal-case font-normal ml-1" style={{ color: 'var(--c-text-3)', letterSpacing: 0 }}>
                      — vacío = sin cambios
                    </span>
                  )}
                </label>
                <input
                  type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })}
                  style={inputStyle} placeholder="••••••••"
                  {...(!editando ? { required: true } : {})}
                  onFocus={onFocus} onBlur={onBlur}
                />
              </div>

              {error && (
                <div
                  className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-[12px]"
                  style={{ background: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.18)', color: 'var(--c-red)' }}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-current flex-shrink-0" />
                  {error}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button" onClick={cerrarForm}
                  className="flex-1 py-2 text-[13px] font-semibold rounded-lg transition-colors"
                  style={{ border: '1px solid var(--c-border)', color: 'var(--c-text-2)', background: 'transparent', cursor: 'pointer' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit" disabled={saving}
                  className="flex-1 py-2 text-[13px] font-semibold rounded-lg text-white disabled:opacity-50"
                  style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)', boxShadow: '0 3px 10px rgba(79,70,229,0.3)', border: 'none', cursor: 'pointer' }}
                >
                  {saving ? 'Guardando…' : editando ? 'Actualizar' : 'Crear'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </Layout>
  )
}
