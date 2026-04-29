import { useEffect, useState } from 'react'
import { FileText } from 'lucide-react'
import Layout from '../../components/Layout'
import api from '../../services/api'

interface Log {
  id: number; usuario: string; accion: string; tabla_afectada: string | null
  registro_id: number | null; descripcion: string | null; created_at: string | null
}

const accionConfig: Record<string, { bg: string; color: string }> = {
  crear:      { bg: 'var(--chip-crear-bg)',      color: 'var(--chip-crear-fg)'      },
  actualizar: { bg: 'var(--chip-actualizar-bg)', color: 'var(--chip-actualizar-fg)' },
  eliminar:   { bg: 'var(--chip-eliminar-bg)',   color: 'var(--chip-eliminar-fg)'   },
  aprobar:    { bg: 'var(--chip-aprobar-bg)',    color: 'var(--chip-aprobar-fg)'    },
  publicar:   { bg: 'var(--chip-publicar-bg)',   color: 'var(--chip-publicar-fg)'   },
  pendiente:  { bg: 'var(--chip-pendiente-bg)',  color: 'var(--chip-pendiente-fg)'  },
  aprobado:   { bg: 'var(--chip-aprobado-bg)',   color: 'var(--chip-aprobado-fg)'   },
  publicado:  { bg: 'var(--chip-publicado-bg)',  color: 'var(--chip-publicado-fg)'  },
}

export default function Auditoria() {
  const [logs, setLogs] = useState<Log[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/auditoria/')
      .then(res => setLogs(res.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const formatFecha = (fecha: string | null) => {
    if (!fecha) return '—'
    return new Intl.DateTimeFormat('es-MX', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    }).format(new Date(fecha))
  }

  const thStyle = {
    fontFamily: 'Assistant, sans-serif', color: 'var(--c-text-3)',
    background: 'var(--c-surface-2)',
    borderBottom: '1px solid var(--c-border)', textAlign: 'left' as const,
    padding: '10px 16px', fontSize: '11px', fontWeight: 700,
    textTransform: 'uppercase' as const, letterSpacing: '0.08em',
  }

  return (
    <Layout>
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <p className="text-sm" style={{ color: 'var(--c-text-3)' }}>Cargando…</p>
        </div>
      ) : logs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center"
            style={{ background: 'rgba(79,126,255,0.06)', border: '1px solid var(--c-border)' }}>
            <FileText size={22} style={{ color: 'var(--c-text-3)' }} />
          </div>
          <p className="text-sm" style={{ color: 'var(--c-text-3)' }}>No hay registros de auditoría aún</p>
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden" style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm" style={{ tableLayout: 'fixed' }}>
              <colgroup>
                <col style={{ width: 168 }} />
                <col style={{ width: 160 }} />
                <col style={{ width: 120 }} />
                <col style={{ width: 160 }} />
                <col style={{ width: 88 }} />
                <col />
              </colgroup>
              <thead>
                <tr>
                  {['Fecha', 'Usuario', 'Acción', 'Tabla', 'Registro', 'Descripción'].map(h => (
                    <th key={h} style={thStyle}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {logs.map(log => {
                  const ac = accionConfig[log.accion] || { bg: 'var(--chip-borrador-bg)', color: 'var(--chip-borrador-fg)' }
                  return (
                    <tr key={log.id} className="transition-colors"
                      style={{ borderBottom: '1px solid var(--c-row-border)' }}>
                      <td className="px-4 py-3 text-xs whitespace-nowrap" style={{ color: 'var(--c-text-2)' }}>
                        {formatFecha(log.created_at)}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold" style={{ color: 'var(--c-text-1)' }}>
                        {log.usuario}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider"
                          style={{ background: ac.bg, color: ac.color }}>
                          {log.accion}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs font-mono" style={{ color: 'var(--c-text-2)' }}>
                        {log.tabla_afectada || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono" style={{ color: 'var(--c-text-3)' }}>
                        {log.registro_id || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs" style={{ color: 'var(--c-text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {log.descripcion || '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Layout>
  )
}
