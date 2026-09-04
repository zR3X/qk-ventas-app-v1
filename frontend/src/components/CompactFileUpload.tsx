import { useState, useCallback } from 'react'
import { Upload, X, RefreshCw, FileSpreadsheet, ChevronDown } from 'lucide-react'
import api from '../services/api'

interface Resultado {
  mensaje: string
  nuevos: number
  omitidos: number
  actualizados?: number
  error?: string
}

const fmtSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`

function DropMini({ file, onFile, id }: {
  file: File | null
  onFile: (f: File | null) => void
  id: string
}) {
  const [dragging, setDragging] = useState(false)

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const f = e.dataTransfer.files[0]
    if (f) onFile(f)
  }, [onFile])

  if (file) {
    return (
      <div className="flex items-center gap-1.5 px-2 py-1 rounded-md min-w-0"
        style={{ background: 'var(--c-surface-2)', border: '1px solid var(--c-border)', maxWidth: 220 }}>
        <FileSpreadsheet size={12} style={{ color: 'var(--c-accent)', flexShrink: 0 }} />
        <span className="text-[11px] truncate flex-1" style={{ color: 'var(--c-text-1)' }} title={file.name}>
          {file.name}
        </span>
        <span className="text-[10px] flex-shrink-0" style={{ color: 'var(--c-text-3)' }}>{fmtSize(file.size)}</span>
        <button type="button" onClick={() => {
          const el = document.getElementById(id) as HTMLInputElement | null
          if (el) el.value = ''
          onFile(null)
        }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-text-3)', padding: 0 }}>
          <X size={11} />
        </button>
        <input id={id} type="file" accept=".xls,.xlsx,.csv" className="hidden"
          onChange={e => e.target.files?.[0] && onFile(e.target.files[0])} />
      </div>
    )
  }

  return (
    <button
      type="button"
      className="flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px]"
      style={{
        border: `1px dashed ${dragging ? 'var(--c-accent)' : 'var(--c-border)'}`,
        background: 'transparent',
        color: 'var(--c-text-3)',
        cursor: 'pointer',
      }}
      onClick={() => document.getElementById(id)?.click()}
      onDragEnter={e => { e.preventDefault(); setDragging(true) }}
      onDragOver={e => { e.preventDefault(); setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <Upload size={11} />
      Elegir archivo
      <input id={id} type="file" accept=".xls,.xlsx,.csv" className="hidden"
        onChange={e => e.target.files?.[0] && onFile(e.target.files[0])} />
    </button>
  )
}

interface CompactFileUploadProps {
  endpoint: string
  inputId: string
  accent?: string
  label?: string
  queryParams?: Record<string, string>
  headerRight?: React.ReactNode
  onDone?: () => void
}

export default function CompactFileUpload({
  endpoint,
  inputId,
  accent = '#00ae8e',
  label = 'Subir archivo',
  queryParams,
  headerRight,
  onDone,
}: CompactFileUploadProps) {
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<Resultado | null>(null)

  const subir = async () => {
    if (!file) return
    setLoading(true)
    setResult(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      let url = endpoint
      if (queryParams) {
        const qs = new URLSearchParams(queryParams).toString()
        url += (url.includes('?') ? '&' : '?') + qs
      }
      const res = await api.post(url, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setResult(res.data)
      setFile(null)
      onDone?.()
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } } }
      setResult({
        mensaje: 'Error',
        nuevos: 0,
        omitidos: 0,
        error: e.response?.data?.detail || 'Error al subir archivo',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] font-semibold rounded-lg transition-colors"
        style={{
          border: 'none',
          color: '#fff',
          background: accent,
          cursor: 'pointer',
          opacity: open ? 0.92 : 1,
        }}
      >
        <Upload size={12} />
        {label}
        <ChevronDown size={12} style={{
          transform: open ? 'rotate(180deg)' : 'none',
          transition: 'transform 0.15s',
        }} />
      </button>

      {open && (
        <div
          className="absolute right-0 top-full mt-1.5 z-50 rounded-lg p-2.5 flex flex-col gap-2"
          style={{
            background: 'var(--c-surface)',
            border: '1px solid var(--c-border)',
            boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
            minWidth: 280,
          }}
        >
          {headerRight && <div>{headerRight}</div>}
          <div className="flex items-center gap-2 flex-wrap">
            <DropMini file={file} onFile={f => { setFile(f); setResult(null) }} id={inputId} />
            <button
              type="button"
              onClick={subir}
              disabled={!file || loading}
              className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md text-white disabled:opacity-40"
              style={{ background: accent, border: 'none', cursor: file && !loading ? 'pointer' : 'not-allowed' }}
            >
              {loading ? <RefreshCw size={11} className="animate-spin" /> : <Upload size={11} />}
              {loading ? '…' : 'Subir'}
            </button>
          </div>
          {result && (
            <p className="text-[11px]" style={{ color: result.error ? 'var(--c-red)' : 'var(--c-green)' }}>
              {result.error
                ? result.error
                : `${result.mensaje} · ${result.nuevos} nuevos${result.actualizados ? ` · ${result.actualizados} act.` : ''} · ${result.omitidos} omit.`}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
