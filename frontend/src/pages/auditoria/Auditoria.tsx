import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  FileText, RefreshCw, ChevronLeft, ChevronRight, ExternalLink,
} from 'lucide-react'
import Layout from '../../components/Layout'
import ThemeToggle from '../../components/ThemeToggle'
import TableScroll from '../../components/TableScroll'
import ToolbarSearch from '../../components/ToolbarSearch'
import ColumnFilterChips from '../../components/ColumnFilterChips'
import { useColumnFilters } from '../../hooks/useColumnFilters'
import api from '../../services/api'

interface Log {
  id: number
  usuario: string
  accion: string
  tabla_afectada: string | null
  registro_id: number | null
  descripcion: string | null
  created_at: string | null
}

interface AuditoriaResponse {
  total: number
  items: Log[]
  limit: number
  offset: number
}

const PAGE_SIZE = 50

type AuditColFilterId = 'usuario' | 'accion' | 'tabla_afectada'

const FILTERABLE_COLS: AuditColFilterId[] = ['usuario', 'accion', 'tabla_afectada']
const AUDIT_COL_LABELS: Record<AuditColFilterId, string> = {
  usuario: 'Usuario',
  accion: 'Acción',
  tabla_afectada: 'Entidad',
}

function getAuditColValues(log: Log, col: AuditColFilterId): string[] {
  switch (col) {
    case 'usuario':
      return log.usuario ? [log.usuario] : []
    case 'accion':
      return log.accion ? [log.accion] : []
    case 'tabla_afectada':
      return log.tabla_afectada ? [log.tabla_afectada] : []
  }
}

function auditLabelFor(col: AuditColFilterId, value: string): string {
  if (col === 'accion') return accionMeta(value).label
  if (col === 'tabla_afectada') return tablaLabel(value)
  return value || '—'
}

const ACCION_META: Record<string, { label: string; bg: string; color: string }> = {
  crear:      { label: 'Creación',      bg: 'var(--chip-crear-bg)',      color: 'var(--chip-crear-fg)' },
  actualizar: { label: 'Actualización', bg: 'var(--chip-actualizar-bg)', color: 'var(--chip-actualizar-fg)' },
  eliminar:   { label: 'Eliminación',   bg: 'var(--chip-eliminar-bg)',   color: 'var(--chip-eliminar-fg)' },
  aprobar:    { label: 'Aprobado',      bg: 'var(--chip-aprobado-bg)',   color: 'var(--chip-aprobado-fg)' },
  aprobado:   { label: 'Aprobado',      bg: 'var(--chip-aprobado-bg)',   color: 'var(--chip-aprobado-fg)' },
  publicar:   { label: 'Publicado',     bg: 'var(--chip-publicado-bg)',  color: 'var(--chip-publicado-fg)' },
  publicado:  { label: 'Publicado',     bg: 'var(--chip-publicado-bg)',  color: 'var(--chip-publicado-fg)' },
  pendiente:  { label: 'Pendiente',     bg: 'var(--chip-pendiente-bg)',  color: 'var(--chip-pendiente-fg)' },
  revision:   { label: 'Revisión',      bg: 'rgba(100,116,139,0.12)',    color: '#475569' },
  importar:   { label: 'Importación',   bg: 'rgba(71,85,105,0.1)',       color: '#334155' },
  rechazar:   { label: 'Rechazo',       bg: 'rgba(239,68,68,0.1)',       color: '#dc2626' },
}

const TABLA_META: Record<string, { label: string; linkable?: boolean }> = {
  tabla_general: { label: 'Precios',          linkable: true },
  usuario:       { label: 'Usuarios' },
  tipo_cambio:   { label: 'Tipos de cambio' },
  ysd549:        { label: 'Archivo YSD549' },
  ysd499:        { label: 'Archivo YSD499' },
  simulacion:    { label: 'Simulación' },
  audit_log:     { label: 'Auditoría' },
}

function accionMeta(accion: string) {
  return ACCION_META[accion] || {
    label: accion.charAt(0).toUpperCase() + accion.slice(1),
    bg: 'var(--chip-borrador-bg)',
    color: 'var(--chip-borrador-fg)',
  }
}

function tablaLabel(tabla: string | null) {
  if (!tabla) return '—'
  return TABLA_META[tabla]?.label || tabla
}

function dayKey(iso: string | null) {
  if (!iso) return 'sin-fecha'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'sin-fecha'
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatDayHeading(iso: string | null) {
  if (!iso) return 'Sin fecha'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Sin fecha'
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  if (sameDay(d, today)) return 'Hoy'
  if (sameDay(d, yesterday)) return 'Ayer'
  return new Intl.DateTimeFormat('es-MX', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(d)
}

function formatHora(iso: string | null) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit' }).format(d)
}

function formatFechaCompleta(iso: string | null) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(d)
}

function registroHref(tabla: string | null, id: number | null) {
  if (!id || !tabla) return null
  if (tabla === 'tabla_general') return `/precios/${id}`
  return null
}

export default function Auditoria() {
  const navigate = useNavigate()
  const [logs, setLogs] = useState<Log[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [qDebounced, setQDebounced] = useState('')
  const [page, setPage] = useState(0)

  const {
    colFilterPanel,
    renderFilterHeader,
    filterRows,
    colFiltersActivos,
    clearAllColFilters,
    clearColFilter,
    selectedValuesForCol,
    colFilterLabels,
  } = useColumnFilters<AuditColFilterId, Log>({
    filterableCols: FILTERABLE_COLS,
    data: logs,
    getValues: getAuditColValues,
    colLabels: AUDIT_COL_LABELS,
    labelFor: auditLabelFor,
  })

  useEffect(() => {
    const t = window.setTimeout(() => setQDebounced(q.trim()), 300)
    return () => window.clearTimeout(t)
  }, [q])

  useEffect(() => {
    setPage(0)
  }, [qDebounced])

  const cargar = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<AuditoriaResponse>('/auditoria/', {
        params: {
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
          ...(qDebounced ? { q: qDebounced } : {}),
        },
      })
      setLogs(res.data.items)
      setTotal(res.data.total)
    } catch {
      setError('No se pudieron cargar los registros de auditoría')
      setLogs([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [page, qDebounced])

  useEffect(() => { cargar() }, [cargar])

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const from = total === 0 ? 0 : page * PAGE_SIZE + 1
  const to = Math.min(total, (page + 1) * PAGE_SIZE)
  const filtrosActivos = !!(qDebounced || colFiltersActivos)

  const filteredLogs = useMemo(
    () => filterRows(logs),
    [logs, filterRows, colFiltersActivos],
  )

  const grouped = useMemo(() => {
    const groups: { key: string; heading: string; items: Log[] }[] = []
    for (const log of filteredLogs) {
      const key = dayKey(log.created_at)
      const last = groups[groups.length - 1]
      if (last && last.key === key) last.items.push(log)
      else groups.push({ key, heading: formatDayHeading(log.created_at), items: [log] })
    }
    return groups
  }, [filteredLogs])

  const thStyle: React.CSSProperties = {
    fontFamily: 'Assistant, sans-serif',
    color: 'var(--c-text-3)',
    background: 'var(--c-surface-2)',
    borderBottom: '1px solid var(--c-border)',
    textAlign: 'left',
    padding: '10px 16px',
    fontSize: '11px',
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
    position: 'sticky',
    top: 0,
    zIndex: 2,
  }

  const pageToolbar = (
    <div className="flex flex-wrap items-center gap-3 px-5 py-2.5">
      <div className="flex-shrink-0 min-w-[140px]">
        <p
          className="text-[15px] font-bold leading-tight"
          style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}
        >
          Auditoría
        </p>
        <p className="text-[11px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
          {loading ? 'Cargando…' : `${total.toLocaleString('es-MX')} evento${total === 1 ? '' : 's'}`}
        </p>
      </div>
      <div className="flex-1 min-w-[200px] flex justify-center">
        <ToolbarSearch
          value={q}
          onChange={setQ}
          placeholder="Buscar por usuario, acción o descripción…"
        />
      </div>
      <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
        <button
          type="button"
          onClick={cargar}
          disabled={loading}
          className="w-8 h-8 rounded-lg flex items-center justify-center"
          style={{
            background: 'var(--c-surface-2)',
            border: '1px solid var(--c-border)',
            color: 'var(--c-text-3)',
            cursor: loading ? 'wait' : 'pointer',
          }}
          title="Actualizar"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : undefined} />
        </button>
        <div className="w-px h-5 mx-0.5" style={{ background: 'var(--c-border)' }} />
        <ThemeToggle />
      </div>
    </div>
  )

  return (
    <Layout hideNavbar toolbar={pageToolbar}>
      {colFilterPanel}
      <ColumnFilterChips
        filterableCols={FILTERABLE_COLS}
        selectedValuesForCol={selectedValuesForCol}
        colFilterLabels={colFilterLabels}
        clearColFilter={clearColFilter}
        clearAllColFilters={clearAllColFilters}
        labelFor={auditLabelFor}
      />

      {error && (
        <div
          className="rounded-xl px-4 py-2.5 text-[13px] mb-3"
          style={{ background: 'rgba(242,79,79,0.1)', border: '1px solid rgba(242,79,79,0.2)', color: 'var(--c-red)' }}
        >
          {error}
        </div>
      )}

      {loading && logs.length === 0 ? (
        <div className="flex items-center justify-center py-20 gap-2" style={{ color: 'var(--c-text-3)' }}>
          <RefreshCw size={16} className="animate-spin" />
          <span className="text-[13px]">Cargando eventos…</span>
        </div>
      ) : total === 0 ? (
        <div
          className="rounded-xl px-6 py-16 flex flex-col items-center text-center"
          style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}
        >
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center mb-3"
            style={{ background: 'rgba(79,126,255,0.08)', border: '1px solid var(--c-border)' }}
          >
            <FileText size={22} style={{ color: 'var(--c-text-3)' }} />
          </div>
          <p className="text-[15px] font-semibold" style={{ color: 'var(--c-text-1)' }}>
            {filtrosActivos ? 'Sin resultados' : 'Sin registros de auditoría'}
          </p>
          <p className="text-[13px] mt-1 max-w-sm" style={{ color: 'var(--c-text-3)' }}>
            {filtrosActivos
              ? 'Prueba con otros filtros o limpia la búsqueda.'
              : 'Aquí aparecerán los cambios de precios, aprobaciones, importaciones y usuarios.'}
          </p>
          {filtrosActivos && (
            <button
              type="button"
              onClick={() => { setQ(''); clearAllColFilters() }}
              className="mt-4 text-[12px] font-semibold px-3 py-1.5 rounded-lg"
              style={{ background: 'var(--c-accent)', color: '#fff', border: 'none', cursor: 'pointer' }}
            >
              Limpiar filtros
            </button>
          )}
        </div>
      ) : (
        <div
          className="rounded-xl overflow-hidden"
          style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}
        >
          <TableScroll>
            <table className="w-full text-sm" style={{ tableLayout: 'fixed', minWidth: 920 }}>
              <colgroup>
                <col style={{ width: 88 }} />
                <col style={{ width: 150 }} />
                <col style={{ width: 118 }} />
                <col style={{ width: 130 }} />
                <col style={{ width: 88 }} />
                <col />
              </colgroup>
              <thead>
                <tr>
                  <th style={thStyle}>Hora</th>
                  {renderFilterHeader('usuario', 'Usuario', { thStyle })}
                  {renderFilterHeader('accion', 'Acción', { thStyle })}
                  {renderFilterHeader('tabla_afectada', 'Entidad', { thStyle })}
                  <th style={thStyle}>Registro</th>
                  <th style={thStyle}>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {grouped.map(group => (
                  <Fragment key={group.key}>
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-2 text-[11px] font-bold uppercase tracking-wider"
                        style={{
                          background: 'rgba(0,174,142,0.04)',
                          color: 'var(--c-text-3)',
                          borderBottom: '1px solid var(--c-border)',
                        }}
                      >
                        {group.heading}
                        <span className="ml-2 font-medium normal-case tracking-normal" style={{ color: 'var(--c-text-3)', opacity: 0.8 }}>
                          · {group.items.length}
                        </span>
                      </td>
                    </tr>
                    {group.items.map(log => {
                      const ac = accionMeta(log.accion)
                      const href = registroHref(log.tabla_afectada, log.registro_id)
                      return (
                        <tr
                          key={log.id}
                          className="transition-colors"
                          style={{ borderBottom: '1px solid var(--c-row-border)' }}
                          onMouseEnter={e => { e.currentTarget.style.background = 'var(--c-row-hover)' }}
                          onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
                        >
                          <td className="px-4 py-3" title={formatFechaCompleta(log.created_at)}>
                            <span className="text-[12px] font-semibold tabular-nums" style={{ color: 'var(--c-text-1)' }}>
                              {formatHora(log.created_at)}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="text-[12px] font-semibold truncate block" style={{ color: 'var(--c-text-1)' }}>
                              {log.usuario}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className="inline-flex items-center text-[10px] font-bold px-2.5 py-1 rounded-full tracking-wide"
                              style={{ background: ac.bg, color: ac.color }}
                            >
                              {ac.label}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="text-[12px]" style={{ color: 'var(--c-text-2)' }}>
                              {tablaLabel(log.tabla_afectada)}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {href ? (
                              <button
                                type="button"
                                onClick={() => navigate(href)}
                                className="inline-flex items-center gap-1 text-[12px] font-semibold tabular-nums"
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: 'var(--c-accent)',
                                  cursor: 'pointer',
                                  padding: 0,
                                }}
                                title="Abrir registro"
                              >
                                #{log.registro_id}
                                <ExternalLink size={11} />
                              </button>
                            ) : (
                              <span className="text-[12px] tabular-nums" style={{ color: 'var(--c-text-3)' }}>
                                {log.registro_id != null ? `#${log.registro_id}` : '—'}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <p
                              className="text-[12px] leading-snug"
                              style={{
                                color: 'var(--c-text-2)',
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                              }}
                              title={log.descripcion || undefined}
                            >
                              {log.descripcion || '—'}
                            </p>
                          </td>
                        </tr>
                      )
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </TableScroll>

          <div
            className="px-4 py-3 flex flex-wrap items-center justify-between gap-3"
            style={{ borderTop: '1px solid var(--c-border)', background: 'var(--c-surface-2)' }}
          >
            <p className="text-[12px]" style={{ color: 'var(--c-text-3)' }}>
              Mostrando {from.toLocaleString('es-MX')}–{to.toLocaleString('es-MX')} de {total.toLocaleString('es-MX')}
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 0 || loading}
                onClick={() => setPage(p => Math.max(0, p - 1))}
                className="w-8 h-8 rounded-lg flex items-center justify-center disabled:opacity-35"
                style={{
                  border: '1px solid var(--c-border)',
                  background: 'var(--c-surface)',
                  color: 'var(--c-text-2)',
                  cursor: page <= 0 ? 'not-allowed' : 'pointer',
                }}
                title="Anterior"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="text-[12px] font-semibold px-2 tabular-nums" style={{ color: 'var(--c-text-2)' }}>
                {page + 1} / {pages}
              </span>
              <button
                type="button"
                disabled={page + 1 >= pages || loading}
                onClick={() => setPage(p => p + 1)}
                className="w-8 h-8 rounded-lg flex items-center justify-center disabled:opacity-35"
                style={{
                  border: '1px solid var(--c-border)',
                  background: 'var(--c-surface)',
                  color: 'var(--c-text-2)',
                  cursor: page + 1 >= pages ? 'not-allowed' : 'pointer',
                }}
                title="Siguiente"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  )
}
