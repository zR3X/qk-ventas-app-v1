import { useState, useRef, useCallback } from 'react'
import { Upload, CheckCircle, AlertCircle, FileSpreadsheet, X, RefreshCw } from 'lucide-react'
import Layout from '../../components/Layout'
import MonthPicker from '../../components/MonthPicker'
import api from '../../services/api'

interface ResultadoCarga { mensaje: string; nuevos: number; omitidos: number; error?: string }

const fmtSize = (bytes: number) => {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/* ── Drop zone component ──────────────────────────────────────── */
function DropZone({ file, onFile, accept, id }: {
  file: File | null
  onFile: (f: File) => void
  accept: string
  id: string
}) {
  const [dragging, setDragging] = useState(false)

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const f = e.dataTransfer.files[0]
    if (f) onFile(f)
  }, [onFile])

  const ext = file?.name.split('.').pop()?.toUpperCase() ?? ''

  if (file) {
    return (
      <div
        className="flex items-center gap-3 px-4 py-3.5 rounded-xl"
        style={{ background: 'rgba(79,70,229,0.05)', border: '1.5px solid rgba(79,70,229,0.2)' }}
      >
        <div
          className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ background: 'rgba(79,70,229,0.1)' }}
        >
          <FileSpreadsheet size={17} style={{ color: 'var(--c-accent)' }} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-semibold truncate" style={{ color: 'var(--c-text-1)' }}>
            {file.name}
          </p>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--c-text-3)' }}>
            {ext} · {fmtSize(file.size)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const el = document.getElementById(id) as HTMLInputElement | null
            if (el) el.value = ''
            onFile(null as unknown as File)
          }}
          className="w-6 h-6 flex items-center justify-center rounded-md transition-colors flex-shrink-0"
          style={{ color: 'var(--c-text-3)', background: 'transparent', border: 'none', cursor: 'pointer' }}
          onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-red)'}
          onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.color = 'var(--c-text-3)'}
        >
          <X size={13} />
        </button>
        <input id={id} type="file" accept={accept} className="hidden"
          onChange={e => e.target.files?.[0] && onFile(e.target.files[0])} />
      </div>
    )
  }

  return (
    <div
      className="rounded-xl p-8 text-center cursor-pointer transition-all"
      style={{
        border: `2px dashed ${dragging ? 'var(--c-accent)' : 'var(--c-border)'}`,
        background: dragging ? 'rgba(79,70,229,0.04)' : 'var(--c-surface-2)',
      }}
      onClick={() => document.getElementById(id)?.click()}
      onDragEnter={e => { e.preventDefault(); setDragging(true) }}
      onDragOver={e => { e.preventDefault(); setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onMouseEnter={e => { if (!dragging) (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--c-border-2)' }}
      onMouseLeave={e => { if (!dragging) (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--c-border)' }}
    >
      <div
        className="w-10 h-10 rounded-xl mx-auto mb-3 flex items-center justify-center"
        style={{
          background: dragging ? 'rgba(79,70,229,0.1)' : 'var(--c-surface)',
          border: '1px solid var(--c-border)',
          transition: 'all 0.15s',
        }}
      >
        <Upload size={18} style={{ color: dragging ? 'var(--c-accent)' : 'var(--c-text-3)' }} />
      </div>
      <p className="text-[13px] font-medium mb-1" style={{ color: dragging ? 'var(--c-accent)' : 'var(--c-text-2)' }}>
        {dragging ? 'Suelta el archivo aquí' : 'Arrastra o haz clic para seleccionar'}
      </p>
      <p className="text-[11px]" style={{ color: 'var(--c-text-3)' }}>
        {accept.split(',').map(a => a.replace('.', '').toUpperCase()).join(', ')}
      </p>
      <input id={id} type="file" accept={accept} className="hidden"
        onChange={e => e.target.files?.[0] && onFile(e.target.files[0])} />
    </div>
  )
}

/* ── Progress bar ─────────────────────────────────────────────── */
function UploadProgress({ progress }: { progress: number }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium" style={{ color: 'var(--c-text-2)' }}>
          Subiendo archivo…
        </span>
        <span className="text-[11px] font-bold num" style={{ color: 'var(--c-accent)' }}>
          {progress}%
        </span>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--c-border)' }}>
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{
            width: `${progress}%`,
            background: 'linear-gradient(90deg, #4f46e5, #818cf8)',
          }}
        />
      </div>
    </div>
  )
}

/* ── Result banner ────────────────────────────────────────────── */
function ResultBanner({ resultado }: { resultado: ResultadoCarga }) {
  if (resultado.error) {
    return (
      <div
        className="flex items-start gap-3 p-3.5 rounded-xl"
        style={{ background: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.18)' }}
      >
        <AlertCircle size={16} style={{ color: 'var(--c-red)', flexShrink: 0, marginTop: 1 }} />
        <div>
          <p className="text-[13px] font-semibold" style={{ color: 'var(--c-red)' }}>Error al procesar</p>
          <p className="text-[12px] mt-0.5" style={{ color: 'var(--c-text-2)' }}>{resultado.error}</p>
        </div>
      </div>
    )
  }
  return (
    <div
      className="flex items-start gap-3 p-3.5 rounded-xl"
      style={{ background: 'rgba(22,163,74,0.06)', border: '1px solid rgba(22,163,74,0.18)' }}
    >
      <CheckCircle size={16} style={{ color: 'var(--c-green)', flexShrink: 0, marginTop: 1 }} />
      <div className="flex-1">
        <p className="text-[13px] font-semibold" style={{ color: 'var(--c-green)' }}>
          {resultado.mensaje}
        </p>
        <div className="flex items-center gap-4 mt-1.5">
          <div className="flex items-center gap-1.5">
            <span
              className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full"
              style={{ background: 'rgba(22,163,74,0.12)', color: '#15803d' }}
            >
              {resultado.nuevos} nuevos
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full"
              style={{ background: 'rgba(100,116,139,0.1)', color: 'var(--c-text-3)' }}
            >
              {resultado.omitidos} omitidos
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ── Step label ───────────────────────────────────────────────── */
function Step({ n, label }: { n: number; label: string }) {
  return (
    <div className="flex items-center gap-2 mb-2">
      <div
        className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 text-[10px] font-bold"
        style={{ background: 'rgba(79,70,229,0.1)', color: 'var(--c-accent)' }}
      >
        {n}
      </div>
      <span
        className="text-[11px] font-bold uppercase tracking-widest"
        style={{ color: 'var(--c-text-3)' }}
      >
        {label}
      </span>
    </div>
  )
}

/* ── Main page ────────────────────────────────────────────────── */
export default function Archivos() {
  const [fileYsd, setFileYsd]     = useState<File | null>(null)
  const [fileSim, setFileSim]     = useState<File | null>(null)
  const [periodoSim, setPeriodoSim] = useState(() => {
    const now = new Date()
    const meses = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
    return `${meses[now.getMonth()]} ${now.getFullYear()}`
  })
  const [loadingYsd, setLoadingYsd] = useState(false)
  const [loadingSim, setLoadingSim] = useState(false)
  const [progressYsd, setProgressYsd] = useState(0)
  const [progressSim, setProgressSim] = useState(0)
  const [resultYsd, setResultYsd] = useState<ResultadoCarga | null>(null)
  const [resultSim, setResultSim] = useState<ResultadoCarga | null>(null)

  const handleSubir = async (
    file: File,
    endpoint: string,
    setLoading: (v: boolean) => void,
    setProgress: (v: number) => void,
    setResult: (v: ResultadoCarga) => void,
    setFile: (v: File | null) => void,
  ) => {
    setLoading(true); setProgress(0)
    try {
      const fd = new FormData(); fd.append('file', file)
      const res = await api.post(endpoint, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (e) => {
          const pct = e.total ? Math.round((e.loaded / e.total) * 100) : 0
          setProgress(pct)
        },
      })
      setProgress(100)
      setResult(res.data)
      setFile(null)
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } } }
      setResult({ mensaje: 'Error', nuevos: 0, omitidos: 0, error: e.response?.data?.detail || 'Error al subir archivo' })
    } finally {
      setLoading(false)
    }
  }

  const card: React.CSSProperties = {
    background: 'var(--c-surface)',
    border: '1px solid var(--c-border)',
    boxShadow: 'var(--c-card-shadow)',
    borderRadius: 12,
  }
  const labelStyle: React.CSSProperties = {
    fontFamily: 'Red Hat Display, sans-serif',
    color: 'var(--c-text-3)',
    fontSize: 11, fontWeight: 700,
    textTransform: 'uppercase', letterSpacing: '0.07em',
  }

  return (
    <Layout>
      <div className="grid grid-cols-2 gap-5" style={{ maxWidth: 920 }}>

        {/* ── YSD549 ───────────────────────────────────────────── */}
        <div className="p-5 flex flex-col gap-4" style={card}>
          {/* Header */}
          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ background: 'rgba(79,70,229,0.08)', border: '1px solid rgba(79,70,229,0.15)' }}
            >
              <FileSpreadsheet size={18} style={{ color: 'var(--c-accent)' }} />
            </div>
            <div>
              <h3
                className="text-[14px] font-bold"
                style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}
              >
                Archivo YSD549
              </h3>
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--c-text-2)' }}>
                Precios de referencia por cliente y material
              </p>
            </div>
          </div>

          <div className="h-px" style={{ background: 'var(--c-border)' }} />

          {/* Drop zone */}
          <div>
            <label className="block mb-2" style={labelStyle}>Archivo</label>
            <DropZone
              id="file-ysd549"
              file={fileYsd}
              onFile={setFileYsd}
              accept=".xls,.xlsx,.csv"
            />
          </div>

          {/* Progress */}
          {loadingYsd && <UploadProgress progress={progressYsd} />}

          {/* Result */}
          {resultYsd && !loadingYsd && <ResultBanner resultado={resultYsd} />}

          {/* Action */}
          <button
            onClick={() => handleSubir(fileYsd!, '/archivos/ysd549', setLoadingYsd, setProgressYsd, setResultYsd, setFileYsd)}
            disabled={!fileYsd || loadingYsd}
            className="flex items-center justify-center gap-2 w-full py-2.5 text-[13px] font-semibold rounded-lg text-white transition-all disabled:opacity-40"
            style={{
              background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
              boxShadow: fileYsd && !loadingYsd ? '0 3px 10px rgba(79,70,229,0.35)' : 'none',
              border: 'none',
              cursor: fileYsd && !loadingYsd ? 'pointer' : 'not-allowed',
              marginTop: 'auto',
            }}
          >
            {loadingYsd
              ? <><RefreshCw size={14} className="animate-spin" /> Procesando…</>
              : <><Upload size={14} /> Subir YSD549</>
            }
          </button>
        </div>

        {/* ── Simulación ───────────────────────────────────────── */}
        <div className="p-5 flex flex-col gap-4" style={card}>
          {/* Header */}
          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ background: 'rgba(22,163,74,0.08)', border: '1px solid rgba(22,163,74,0.15)' }}
            >
              <FileSpreadsheet size={18} style={{ color: 'var(--c-green)' }} />
            </div>
            <div>
              <h3
                className="text-[14px] font-bold"
                style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}
              >
                Archivo de Simulación
              </h3>
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--c-text-2)' }}>
                Costos variables esperados por material y planta
              </p>
            </div>
          </div>

          <div className="h-px" style={{ background: 'var(--c-border)' }} />

          {/* Step 1 — Periodo */}
          <div>
            <Step n={1} label="Selecciona el periodo" />
            <MonthPicker value={periodoSim} onChange={setPeriodoSim} />
          </div>

          {/* Step 2 — Archivo */}
          <div>
            <Step n={2} label="Selecciona el archivo" />
            <DropZone
              id="file-simulacion"
              file={fileSim}
              onFile={setFileSim}
              accept=".xls,.xlsx,.csv"
            />
          </div>

          {/* Summary chip when both ready */}
          {fileSim && periodoSim && !loadingSim && !resultSim && (
            <div
              className="flex items-center gap-2 px-3 py-2 rounded-lg"
              style={{ background: 'rgba(22,163,74,0.06)', border: '1px solid rgba(22,163,74,0.15)' }}
            >
              <CheckCircle size={13} style={{ color: 'var(--c-green)', flexShrink: 0 }} />
              <span className="text-[12px]" style={{ color: 'var(--c-text-2)' }}>
                Listo para subir · periodo <strong style={{ color: 'var(--c-text-1)' }}>{periodoSim}</strong>
              </span>
            </div>
          )}

          {/* Progress */}
          {loadingSim && <UploadProgress progress={progressSim} />}

          {/* Result */}
          {resultSim && !loadingSim && <ResultBanner resultado={resultSim} />}

          {/* Action */}
          <button
            onClick={() => handleSubir(
              fileSim!,
              `/archivos/simulacion?periodo=${periodoSim}`,
              setLoadingSim, setProgressSim, setResultSim, setFileSim
            )}
            disabled={!fileSim || loadingSim}
            className="flex items-center justify-center gap-2 w-full py-2.5 text-[13px] font-semibold rounded-lg text-white transition-all disabled:opacity-40"
            style={{
              background: 'linear-gradient(135deg, #16a34a 0%, #22c55e 100%)',
              boxShadow: fileSim && !loadingSim ? '0 3px 10px rgba(22,163,74,0.3)' : 'none',
              border: 'none',
              cursor: fileSim && !loadingSim ? 'pointer' : 'not-allowed',
              marginTop: 'auto',
            }}
          >
            {loadingSim
              ? <><RefreshCw size={14} className="animate-spin" /> Procesando…</>
              : <><Upload size={14} /> Subir Simulación</>
            }
          </button>
        </div>

      </div>
    </Layout>
  )
}
