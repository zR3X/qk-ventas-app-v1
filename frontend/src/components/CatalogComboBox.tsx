import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Plus, X, Search } from 'lucide-react'

export interface Opcion { id: number; nombre: string; codigo?: string; fk_cliente?: number }

interface Props {
  codeLabel: string
  options: Opcion[]
  value: string
  onChange: (id: string, item: Opcion | null) => void
  onCreate?: (codigo: string, nombre: string) => Promise<Opcion>
  disabled?: boolean
  placeholder?: string
}

interface MenuPos {
  top: number
  left: number
  width: number
}

export default function CatalogComboBox({
  codeLabel, options, value, onChange, onCreate, disabled, placeholder,
}: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [newCodigo, setNewCodigo] = useState('')
  const [newNombre, setNewNombre] = useState('')
  const [saving, setSaving] = useState(false)
  const [createError, setCreateError] = useState('')
  const [menuPos, setMenuPos] = useState<MenuPos | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const codigoRef = useRef<HTMLInputElement>(null)

  const selected = options.find(o => String(o.id) === value) ?? null

  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => {
      const t = e.target as Node
      if (triggerRef.current?.contains(t) || menuRef.current?.contains(t)) return
      setOpen(false)
      setCreating(false)
      setQuery('')
      setCreateError('')
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])

  useEffect(() => {
    if (!open || !triggerRef.current) {
      setMenuPos(null)
      return
    }
    const update = () => {
      const rect = triggerRef.current!.getBoundingClientRect()
      setMenuPos({
        top: rect.bottom + 4,
        left: rect.left,
        width: rect.width,
      })
    }
    update()
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [open])

  const filtered = options.filter(o => {
    const q = query.toLowerCase()
    return o.nombre.toLowerCase().includes(q) || (o.codigo?.toLowerCase().includes(q) ?? false)
  })

  const handleSelect = (o: Opcion) => {
    onChange(String(o.id), o)
    setOpen(false)
    setQuery('')
    setCreating(false)
  }

  const handleOpen = () => {
    if (disabled) return
    setOpen(true)
    setQuery('')
    setCreating(false)
    setCreateError('')
    setTimeout(() => inputRef.current?.focus(), 30)
  }

  const handleStartCreate = () => {
    setCreating(true)
    setNewNombre(query)
    setNewCodigo('')
    setCreateError('')
    setTimeout(() => codigoRef.current?.focus(), 30)
  }

  const handleCreate = async () => {
    if (!onCreate || !newCodigo.trim() || !newNombre.trim()) return
    setSaving(true)
    setCreateError('')
    try {
      const item = await onCreate(newCodigo.trim(), newNombre.trim())
      onChange(String(item.id), item)
      setOpen(false)
      setCreating(false)
      setQuery('')
      setNewCodigo('')
      setNewNombre('')
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } } }
      setCreateError(e.response?.data?.detail || 'Error al guardar')
    } finally { setSaving(false) }
  }

  const triggerStyle: React.CSSProperties = {
    background: 'var(--c-surface-2)',
    border: open ? '1px solid var(--c-accent)' : '1px solid var(--c-border)',
    color: selected ? 'var(--c-text-1)' : 'var(--c-text-3)',
    borderRadius: 8, fontSize: 13, outline: 'none', width: '100%',
    padding: '7px 10px', cursor: disabled ? 'not-allowed' : 'pointer',
    display: 'flex', alignItems: 'center', gap: 7, opacity: disabled ? 0.5 : 1,
    minHeight: 36, textAlign: 'left',
  }

  const miniInput: React.CSSProperties = {
    background: 'var(--c-surface-2)', border: '1px solid var(--c-border)',
    color: 'var(--c-text-1)', borderRadius: 6, fontSize: 12,
    padding: '6px 10px', outline: 'none', width: '100%',
  }

  const dropdownPanel = open && menuPos && createPortal(
    <div
      ref={menuRef}
      onMouseDown={e => e.stopPropagation()}
      style={{
        position: 'fixed',
        top: menuPos.top,
        left: menuPos.left,
        width: menuPos.width,
        zIndex: 10050,
        background: 'var(--c-surface)',
        border: '1px solid var(--c-border)',
        borderRadius: 10,
        overflow: 'hidden',
        boxShadow: '0 8px 28px rgba(0,0,0,0.22)',
      }}
    >
      {!creating && (
        <>
          <div className="flex items-center gap-2 px-3 py-2"
            style={{ borderBottom: '1px solid var(--c-border)' }}>
            <Search size={12} style={{ color: 'var(--c-text-3)', flexShrink: 0 }} />
            <input
              ref={inputRef}
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={`Buscar por nombre o ${codeLabel}…`}
              style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', fontSize: 13, color: 'var(--c-text-1)' }}
            />
            {query && (
              <button type="button" onClick={() => setQuery('')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'var(--c-text-3)', display: 'flex' }}>
                <X size={11} />
              </button>
            )}
          </div>

          <div style={{ maxHeight: 220, overflowY: 'auto' }}>
            {filtered.length === 0 ? (
              <div className="px-3 py-3 text-xs" style={{ color: 'var(--c-text-3)' }}>
                Sin resultados para "{query}"
              </div>
            ) : filtered.map(o => (
              <button key={o.id} type="button" onClick={() => handleSelect(o)}
                className="w-full flex items-center gap-2 px-3 py-2 text-left transition-colors"
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--c-text-1)' }}
                onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.background = 'var(--c-surface-2)'}
                onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.background = 'transparent'}
              >
                <span className="font-mono font-semibold rounded flex-shrink-0"
                  style={{ fontSize: 10, padding: '2px 6px', background: 'rgba(0,174,142,0.08)', color: 'var(--c-accent)' }}>
                  {o.codigo}
                </span>
                <span className="truncate text-xs">{o.nombre}</span>
              </button>
            ))}
          </div>

          {onCreate && (
            <button type="button" onClick={handleStartCreate}
              className="w-full flex items-center gap-2 px-3 py-2.5 text-xs font-semibold transition-colors"
              style={{ borderTop: '1px solid var(--c-border)', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--c-accent)' } as React.CSSProperties}
              onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.background = 'rgba(0,174,142,0.06)'}
              onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.background = 'transparent'}
            >
              <Plus size={12} />
              Crear nuevo{query ? ` "${query}"` : ''}
            </button>
          )}
        </>
      )}

      {creating && onCreate && (
        <div className="p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--c-text-3)' }}>
              Nuevo registro
            </span>
            <button type="button" onClick={() => setCreating(false)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-text-3)', display: 'flex' }}>
              <X size={13} />
            </button>
          </div>

          <div>
            <label style={{ fontSize: 10, color: 'var(--c-text-3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: 4 }}>
              {codeLabel}
            </label>
            <input
              ref={codigoRef}
              value={newCodigo}
              onChange={e => setNewCodigo(e.target.value)}
              placeholder="Ej. 12345678"
              style={miniInput}
            />
          </div>

          <div>
            <label style={{ fontSize: 10, color: 'var(--c-text-3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: 4 }}>
              Nombre
            </label>
            <input
              value={newNombre}
              onChange={e => setNewNombre(e.target.value)}
              placeholder="Nombre completo…"
              style={miniInput}
              onKeyDown={e => e.key === 'Enter' && handleCreate()}
            />
          </div>

          {createError && (
            <p style={{ fontSize: 11, color: 'var(--c-red)', margin: 0 }}>{createError}</p>
          )}

          <div className="flex gap-2 mt-1">
            <button type="button" onClick={() => setCreating(false)}
              className="flex-1 py-1.5 text-xs rounded-lg"
              style={{ background: 'var(--c-surface-2)', border: '1px solid var(--c-border)', color: 'var(--c-text-2)', cursor: 'pointer' }}>
              Cancelar
            </button>
            <button type="button" onClick={handleCreate}
              disabled={saving || !newCodigo.trim() || !newNombre.trim()}
              className="flex-1 py-1.5 text-xs font-semibold rounded-lg text-white disabled:opacity-50"
              style={{ background: 'var(--c-accent)', border: 'none', cursor: 'pointer' }}>
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  )

  return (
    <div ref={rootRef} style={{ position: 'relative', width: '100%' }}>
      <button ref={triggerRef} type="button" onClick={handleOpen} style={triggerStyle}>
        {selected ? (
          <>
            <span className="font-mono font-semibold rounded flex-shrink-0"
              style={{ fontSize: 10, padding: '2px 6px', background: 'rgba(0,174,142,0.1)', color: 'var(--c-accent)' }}>
              {selected.codigo}
            </span>
            <span className="flex-1 truncate" style={{ color: 'var(--c-text-1)' }}>{selected.nombre}</span>
            <span
              role="button"
              onClick={e => { e.stopPropagation(); onChange('', null) }}
              style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', color: 'var(--c-text-3)', flexShrink: 0 }}
            >
              <X size={12} />
            </span>
          </>
        ) : (
          <>
            <span className="flex-1">{placeholder || 'Selecciona…'}</span>
            <ChevronDown size={13} style={{ color: 'var(--c-text-3)', flexShrink: 0 }} />
          </>
        )}
      </button>

      {dropdownPanel}
    </div>
  )
}
