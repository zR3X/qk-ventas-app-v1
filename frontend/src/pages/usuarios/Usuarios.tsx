import { useEffect, useState, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Plus, Pencil, UserX, X, Download, Filter } from 'lucide-react'
import Layout from '../../components/Layout'
import ThemeToggle from '../../components/ThemeToggle'
import TableScroll from '../../components/TableScroll'
import ToolbarSearch from '../../components/ToolbarSearch'
import api from '../../services/api'

interface Usuario { id: number; nombre: string; email: string; rol: string; activo: boolean; codigo_empleado: string | null }

const rolMeta: Record<string, { label: string; fg: string; bg: string }> = {
  administrador:           { label: 'Administrador',   fg: '#334155', bg: 'rgba(51,65,85,0.1)'  },
  vendedor:                { label: 'Vendedor',         fg: '#2563eb', bg: 'rgba(37,99,235,0.08)'   },
  actualizador_precio:     { label: 'Act. Precio',      fg: '#d97706', bg: 'rgba(217,119,6,0.08)'   },
  actualizador_simulacion: { label: 'Act. Simulación',  fg: '#0f766e', bg: 'rgba(15,118,110,0.1)'   },
}

type ColFilterId = 'nombre' | 'email' | 'codigo' | 'rol' | 'estado'

const FILTERABLE_COLS: ColFilterId[] = ['nombre', 'email', 'codigo', 'rol', 'estado']

const COL_FILTER_LABELS: Record<ColFilterId, string> = {
  nombre: 'Nombre',
  email: 'Email',
  codigo: 'Código',
  rol: 'Rol',
  estado: 'Estado',
}

function normalizeSearchText(value: string): string {
  return value
    .replace(/\u00a0/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function normalizeFilterToken(value: string): string {
  return normalizeSearchText(value)
}

function getColFilterValues(u: Usuario, col: ColFilterId): string[] {
  switch (col) {
    case 'nombre':
      return u.nombre ? [u.nombre] : []
    case 'email':
      return u.email ? [u.email] : []
    case 'codigo':
      return u.codigo_empleado ? [u.codigo_empleado] : []
    case 'rol':
      return u.rol ? [u.rol] : []
    case 'estado':
      return [u.activo ? 'activo' : 'inactivo']
  }
}

function uniqueFilterValues(values: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const v of values) {
    const key = normalizeFilterToken(v)
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(v)
  }
  return out.sort((a, b) => a.localeCompare(b, 'es'))
}

function rowMatchesColFilter(u: Usuario, col: ColFilterId, selected: string[]): boolean {
  if (selected.length === 0) return true
  const targets = new Set(selected.map(normalizeFilterToken).filter(Boolean))
  return getColFilterValues(u, col).some(value => targets.has(normalizeFilterToken(value)))
}

function usuarioSearchHaystack(u: Usuario): string {
  return [
    u.nombre,
    u.email,
    u.codigo_empleado,
    rolMeta[u.rol]?.label || u.rol,
    u.activo ? 'activo' : 'inactivo',
  ]
    .filter((v): v is string => v != null && v !== '')
    .join(' ')
}

function usuarioMatchesSearch(u: Usuario, query: string): boolean {
  const tokens = normalizeSearchText(query).split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return true
  const haystack = normalizeSearchText(usuarioSearchHaystack(u))
  return tokens.every(token => haystack.includes(token))
}

function colFilterLabel(col: ColFilterId, value: string): string {
  if (col === 'rol') return rolMeta[value]?.label || value
  if (col === 'estado') return value === 'activo' ? 'Activo' : value === 'inactivo' ? 'Inactivo' : value
  return value || '—'
}

export default function Usuarios() {
  const [usuarios, setUsuarios]   = useState<Usuario[]>([])
  const [loading, setLoading]     = useState(true)
  const [showForm, setShowForm]   = useState(false)
  const [editando, setEditando]   = useState<Usuario | null>(null)
  const [form, setForm]           = useState({ nombre: '', email: '', password: '', rol: 'vendedor', codigo_empleado: '' })
  const [saving, setSaving]       = useState(false)
  const [importing, setImporting] = useState(false)
  const [error, setError]         = useState('')
  const [importMsg, setImportMsg] = useState('')
  const [hoveredId, setHoveredId] = useState<number | null>(null)
  const [busqueda, setBusqueda]   = useState('')
  const [colFilters, setColFilters] = useState<Partial<Record<ColFilterId, string[]>>>({})
  const [openColFilter, setOpenColFilter] = useState<ColFilterId | null>(null)
  const [colFilterPos, setColFilterPos] = useState<{ top: number; left: number } | null>(null)
  const [colFilterQuery, setColFilterQuery] = useState('')
  const colFilterMenuRef = useRef<HTMLDivElement>(null)
  const colFilterBtnRef = useRef<HTMLButtonElement | null>(null)
  const colFilterQueryRef = useRef('')
  const openColFilterRef = useRef<ColFilterId | null>(null)
  const colFilterOptionsRef = useRef<Partial<Record<ColFilterId, string[]>>>({})

  colFilterQueryRef.current = colFilterQuery
  openColFilterRef.current = openColFilter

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
    e.target.style.boxShadow   = '0 0 0 3px rgba(0,174,142,0.1)'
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

  const colFilterOptions = useMemo(() => {
    const opts: Partial<Record<ColFilterId, string[]>> = {}
    for (const col of FILTERABLE_COLS) {
      opts[col] = uniqueFilterValues(usuarios.flatMap(u => getColFilterValues(u, col)))
    }
    return opts
  }, [usuarios])
  colFilterOptionsRef.current = colFilterOptions

  const matchingColOptions = (col: ColFilterId, query: string) => {
    const all = colFilterOptionsRef.current[col] ?? []
    const q = normalizeSearchText(query)
    if (!q) return all
    return all.filter(v => normalizeSearchText(colFilterLabel(col, v)).includes(q)
      || normalizeSearchText(v).includes(q))
  }

  const commitQueryIfNeeded = (col: ColFilterId | null, query: string) => {
    if (!col || !query.trim()) return
    const matches = matchingColOptions(col, query)
    if (matches.length === 0) return
    setColFilters(prev => ({ ...prev, [col]: matches }))
  }

  const closeColFilterMenu = () => {
    commitQueryIfNeeded(openColFilterRef.current, colFilterQueryRef.current)
    setOpenColFilter(null)
    setColFilterQuery('')
  }

  const openColFilterMenu = (col: ColFilterId, btn: HTMLButtonElement) => {
    if (openColFilter === col) {
      closeColFilterMenu()
      return
    }
    if (openColFilter) commitQueryIfNeeded(openColFilter, colFilterQuery)
    colFilterBtnRef.current = btn
    const rect = btn.getBoundingClientRect()
    setColFilterPos({ top: rect.bottom + 4, left: Math.min(rect.left, window.innerWidth - 300) })
    setOpenColFilter(col)
    setColFilterQuery('')
  }

  const toggleColFilterValue = (col: ColFilterId, value: string) => {
    const valueKey = normalizeFilterToken(value)
    setColFilters(prev => {
      const current = prev[col] ?? []
      const exists = current.some(v => normalizeFilterToken(v) === valueKey)
      const next = exists
        ? current.filter(v => normalizeFilterToken(v) !== valueKey)
        : [...current, value]
      if (next.length === 0) {
        const { [col]: _, ...rest } = prev
        return rest
      }
      return { ...prev, [col]: next }
    })
  }

  const selectMatchingColValues = (col: ColFilterId) => {
    const matches = matchingColOptions(col, colFilterQuery)
    if (matches.length === 0) return
    setColFilters(prev => ({ ...prev, [col]: matches }))
    setColFilterQuery('')
  }

  const clearColFilter = (col: ColFilterId) => {
    setColFilters(prev => {
      const { [col]: _, ...rest } = prev
      return rest
    })
    if (openColFilter === col) setColFilterQuery('')
  }

  const clearAllColFilters = () => {
    setColFilters({})
    setOpenColFilter(null)
    setColFilterQuery('')
  }

  const selectedValuesForCol = (col: ColFilterId): string[] => colFilters[col] ?? []

  const colColumnFilterActive = (col: ColFilterId) =>
    selectedValuesForCol(col).length > 0
    || (openColFilter === col && Boolean(colFilterQuery.trim()))

  const colFiltersActivos = FILTERABLE_COLS.filter(col => selectedValuesForCol(col).length > 0).length

  useEffect(() => {
    if (!openColFilter) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (colFilterMenuRef.current?.contains(t) || colFilterBtnRef.current?.contains(t)) return
      closeColFilterMenu()
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [openColFilter])

  useEffect(() => {
    if (!openColFilter || !colFilterBtnRef.current) {
      setColFilterPos(null)
      return
    }
    const update = () => {
      const rect = colFilterBtnRef.current!.getBoundingClientRect()
      setColFilterPos({
        top: rect.bottom + 4,
        left: Math.min(rect.left, window.innerWidth - 300),
      })
    }
    update()
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [openColFilter])

  const filtrados = useMemo(() => {
    let data = usuarios
    if (busqueda.trim()) {
      data = data.filter(u => usuarioMatchesSearch(u, busqueda))
    }
    for (const col of FILTERABLE_COLS) {
      const selected = colFilters[col]
      if (selected?.length) {
        data = data.filter(u => rowMatchesColFilter(u, col, selected))
      }
    }
    if (openColFilter && colFilterQuery.trim()) {
      const q = colFilterQuery
      const col = openColFilter
      data = data.filter(u => {
        const haystack = normalizeSearchText(getColFilterValues(u, col).map(v => colFilterLabel(col, v)).join(' '))
        return normalizeSearchText(q).split(/\s+/).filter(Boolean).every(t => haystack.includes(t))
      })
    }
    return data
  }, [usuarios, busqueda, colFilters, openColFilter, colFilterQuery])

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

  const handleImportarYsd499 = async () => {
    if (!confirm(
      '¿Importar empleados desde YSD499?\n\n'
      + 'Solo se crearán filas cuyo Código (Personnel No.) aún no exista.\n'
      + 'Si el código ya está en Usuarios, se omite: no se cambia correo ni contraseña.\n\n'
      + 'Contraseña temporal (solo nuevos): 123456',
    )) return
    setImporting(true)
    setImportMsg('')
    setError('')
    try {
      const res = await api.post('/auth/usuarios/importar-ysd499')
      const data = res.data as {
        mensaje: string
        creados: number
        omitidos: number
        password_temporal?: string | null
      }
      setImportMsg(
        data.password_temporal
          ? `${data.mensaje}. Contraseña temporal: ${data.password_temporal}`
          : data.mensaje,
      )
      await cargar()
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } } }
      setError(e.response?.data?.detail || 'Error al importar desde YSD499')
    } finally {
      setImporting(false)
    }
  }

  const chip = (fg: string, bg: string, label: string) => (
    <span className="inline-flex items-center text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider"
      style={{ background: bg, color: fg }}>
      {label}
    </span>
  )

  const renderFilterHeader = (col: ColFilterId, label: string) => {
    const isFiltered = colColumnFilterActive(col)
    const filterCount = selectedValuesForCol(col).length
    return (
      <th style={thStyle}>
        <div className="flex items-center gap-1">
          <span>{label}</span>
          <button
            type="button"
            title={isFiltered ? `Filtro activo (${filterCount})` : 'Filtrar columna'}
            onClick={e => { e.stopPropagation(); openColFilterMenu(col, e.currentTarget) }}
            className="inline-flex items-center justify-center w-5 h-5 rounded"
            style={{
              background: isFiltered ? 'rgba(0,174,142,0.12)' : 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: isFiltered ? 'var(--c-accent)' : 'var(--c-text-3)',
              flexShrink: 0,
            }}
          >
            <Filter size={11} fill={isFiltered ? 'currentColor' : 'none'} />
          </button>
        </div>
      </th>
    )
  }

  const colFilterPanel = openColFilter && colFilterPos && createPortal(
    <div
      ref={colFilterMenuRef}
      className="rounded-xl"
      onPointerDown={e => e.stopPropagation()}
      style={{
        position: 'fixed',
        top: colFilterPos.top,
        left: colFilterPos.left,
        zIndex: 10050,
        width: 280,
        maxHeight: 380,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--c-surface)',
        border: '1px solid var(--c-border)',
        boxShadow: '0 8px 24px rgba(0,0,0,0.14)',
      }}
    >
      <div className="px-3 py-2 flex items-center justify-between gap-2" style={{ borderBottom: '1px solid var(--c-border)' }}>
        <p className="text-[10px] font-bold uppercase tracking-widest truncate" style={{ color: 'var(--c-text-3)' }}>
          Filtrar: {COL_FILTER_LABELS[openColFilter]}
        </p>
        {selectedValuesForCol(openColFilter).length > 0 ? (
          <button
            type="button"
            onClick={() => clearColFilter(openColFilter)}
            className="text-[10px] font-semibold flex-shrink-0"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-accent)' }}
          >
            Limpiar
          </button>
        ) : null}
      </div>
      <div className="px-3 py-2 flex flex-col gap-1.5" style={{ borderBottom: '1px solid var(--c-border)' }}>
        <input
          type="text"
          value={colFilterQuery}
          onChange={e => setColFilterQuery(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault()
              selectMatchingColValues(openColFilter)
            }
          }}
          placeholder="Escribe para filtrar…"
          className="w-full text-[12px] px-2 py-1.5 rounded-md"
          style={{
            border: '1px solid var(--c-border)',
            background: 'var(--c-surface-2)',
            color: 'var(--c-text-1)',
            outline: 'none',
          }}
        />
        {colFilterQuery.trim() && (
          <button
            type="button"
            onClick={() => selectMatchingColValues(openColFilter)}
            className="text-[10px] font-semibold text-left"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-accent)', padding: 0 }}
          >
            Aplicar {matchingColOptions(openColFilter, colFilterQuery).length} coincidencias
          </button>
        )}
      </div>
      <div className="py-1 overflow-y-auto flex-1">
        {matchingColOptions(openColFilter, colFilterQuery).map(value => {
          const selected = selectedValuesForCol(openColFilter).some(
            v => normalizeFilterToken(v) === normalizeFilterToken(value),
          )
          return (
            <button
              key={normalizeFilterToken(value) || value}
              type="button"
              onClick={() => toggleColFilterValue(openColFilter, value)}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[12px]"
              style={{
                background: selected ? 'rgba(0,174,142,0.06)' : 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--c-text-1)',
              }}
            >
              <span
                className="flex items-center justify-center w-4 h-4 rounded flex-shrink-0"
                style={{
                  background: selected ? 'var(--c-accent)' : 'transparent',
                  border: `1.5px solid ${selected ? 'var(--c-accent)' : 'var(--c-border-2)'}`,
                }}
              >
                {selected && (
                  <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                    <path d="M1.5 4L3.2 5.7L6.5 2.5" stroke="white" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </span>
              <span className="truncate">{colFilterLabel(openColFilter, value)}</span>
            </button>
          )
        })}
        {matchingColOptions(openColFilter, colFilterQuery).length === 0 && (
          <p className="px-3 py-4 text-center text-[12px]" style={{ color: 'var(--c-text-3)' }}>
            Sin valores
          </p>
        )}
      </div>
    </div>,
    document.body,
  )

  const pageToolbar = (
    <div className="flex flex-wrap items-center gap-3 px-5 py-2.5">
      <div className="flex-shrink-0 min-w-[120px]">
        <p className="text-[15px] font-bold leading-tight"
          style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}>
          Usuarios
        </p>
        <p className="text-[11px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
          {loading
            ? 'Cargando…'
            : filtrados.length === usuarios.length
              ? `${usuarios.length} usuarios`
              : `${filtrados.length} de ${usuarios.length}`}
        </p>
      </div>
      <div className="flex-1 min-w-[180px] flex justify-center">
        <ToolbarSearch
          value={busqueda}
          onChange={setBusqueda}
          placeholder="Buscar por nombre, correo o código…"
        />
      </div>
      <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
        <button
          type="button"
          onClick={handleImportarYsd499}
          disabled={importing}
          className="flex items-center gap-2 px-3 py-2 text-[12px] font-semibold rounded-lg disabled:opacity-50"
          style={{
            background: 'var(--c-surface-2)',
            border: '1px solid var(--c-border)',
            color: 'var(--c-text-2)',
            cursor: importing ? 'wait' : 'pointer',
          }}
          title="Crear usuarios faltantes desde Personnel No. / Name of employee de YSD499"
        >
          <Download size={14} />
          {importing ? 'Importando…' : 'Importar YSD499'}
        </button>
        <button
          onClick={() => { cerrarForm(); setShowForm(true) }}
          className="flex items-center gap-2 px-4 py-2 text-[13px] font-semibold rounded-lg text-white"
          style={{ background: '#00ae8e', boxShadow: '0 3px 10px rgba(0,174,142,0.35)', border: 'none', cursor: 'pointer' }}
        >
          <Plus size={14} /> Nuevo usuario
        </button>
        <div className="w-px h-5 mx-0.5" style={{ background: 'var(--c-border)' }} />
        <ThemeToggle />
      </div>
    </div>
  )

  return (
    <Layout hideNavbar toolbar={pageToolbar}>
      {colFilterPanel}
      {importMsg && (
        <div
          className="rounded-xl px-4 py-2.5 text-[13px] mb-4"
          style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.25)', color: '#16a34a' }}
        >
          {importMsg}
        </div>
      )}
      {error && !showForm && (
        <div
          className="rounded-xl px-4 py-2.5 text-[13px] mb-4"
          style={{ background: 'rgba(242,79,79,0.1)', border: '1px solid rgba(242,79,79,0.2)', color: 'var(--c-red)' }}
        >
          {error}
        </div>
      )}
      <div className="flex flex-col md:flex-row gap-5 items-stretch md:items-start">
        <div className="flex-1 min-w-0 overflow-hidden" style={card}>
          {colFiltersActivos > 0 && (
            <div
              className="px-3 py-2 flex flex-wrap items-center gap-1.5"
              style={{ borderBottom: '1px solid var(--c-border)' }}
            >
              {FILTERABLE_COLS.map(col => {
                const vals = colFilters[col]
                if (!vals?.length) return null
                return (
                  <button
                    key={col}
                    type="button"
                    onClick={() => clearColFilter(col)}
                    className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full max-w-[220px]"
                    style={{
                      background: 'rgba(0,174,142,0.1)',
                      color: 'var(--c-accent)',
                      border: '1px solid rgba(0,174,142,0.2)',
                      cursor: 'pointer',
                    }}
                    title="Quitar filtro"
                  >
                    <span className="truncate">
                      {COL_FILTER_LABELS[col]}: {vals.length === 1 ? colFilterLabel(col, vals[0]) : `${vals.length} valores`}
                    </span>
                    <X size={10} className="flex-shrink-0" />
                  </button>
                )
              })}
              <button
                type="button"
                onClick={clearAllColFilters}
                className="text-[11px] font-semibold px-2 py-0.5"
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-text-3)' }}
              >
                Limpiar columnas
              </button>
            </div>
          )}
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>Cargando…</p>
            </div>
          ) : usuarios.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>Sin usuarios registrados</p>
            </div>
          ) : filtrados.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <p className="text-[13px]" style={{ color: 'var(--c-text-3)' }}>Sin resultados con los filtros actuales</p>
              {(busqueda || colFiltersActivos > 0) && (
                <button
                  type="button"
                  onClick={() => { setBusqueda(''); clearAllColFilters() }}
                  className="text-[12px] font-semibold"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-accent)' }}
                >
                  Limpiar búsqueda
                </button>
              )}
            </div>
          ) : (
            <TableScroll>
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
                    {renderFilterHeader('nombre', 'Nombre')}
                    {renderFilterHeader('email', 'Email')}
                    {!showForm && renderFilterHeader('codigo', 'Código')}
                    {renderFilterHeader('rol', 'Rol')}
                    {renderFilterHeader('estado', 'Estado')}
                    <th style={thStyle} />
                  </tr>
                </thead>
                <tbody>
                  {filtrados.map((u, idx) => {
                    const rm  = rolMeta[u.rol] ?? { label: u.rol, fg: 'var(--c-text-2)', bg: 'var(--c-surface-2)' }
                    const hov = hoveredId === u.id
                    const isEditing = editando?.id === u.id
                    return (
                      <tr
                        key={u.id}
                        style={{
                          borderBottom: '1px solid var(--c-row-border)',
                          background: isEditing
                            ? 'rgba(0,174,142,0.04)'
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
                              style={{ background: '#00ae8e', fontSize: 10, fontWeight: 700 }}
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
                              style={{ color: isEditing ? 'var(--c-accent)' : 'var(--c-text-3)', background: isEditing ? 'rgba(0,174,142,0.08)' : 'transparent', border: 'none', cursor: 'pointer' }}
                              onMouseEnter={e => { if (!isEditing) { (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-accent)'; (e.currentTarget as HTMLButtonElement).style.background = 'rgba(0,174,142,0.08)' }}}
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
            </TableScroll>
          )}
        </div>

        {showForm && (
          <div className="flex-shrink-0 p-5 w-full md:w-[360px] order-first md:order-none" style={card}>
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
                  style={{ background: '#00ae8e', fontSize: 10, fontWeight: 700 }}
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
                  <label className="block mb-1.5" style={labelStyle}>Código empleado</label>
                  <input
                    value={form.codigo_empleado} onChange={e => setForm({ ...form, codigo_empleado: e.target.value })}
                    style={inputStyle} placeholder="00000001"
                    onFocus={onFocus} onBlur={onBlur}
                  />
                </div>
              </div>
              <div>
                <label className="block mb-1.5" style={labelStyle}>
                  {editando ? 'Nueva contraseña (opcional)' : 'Contraseña'}
                </label>
                <input
                  type="password" value={form.password}
                  onChange={e => setForm({ ...form, password: e.target.value })}
                  style={inputStyle} required={!editando} placeholder="••••••••"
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
                  style={{ background: '#00ae8e', boxShadow: '0 3px 10px rgba(0,174,142,0.3)', border: 'none', cursor: 'pointer' }}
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
