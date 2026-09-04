import { useEffect, useState } from 'react'
import { AlertTriangle, X } from 'lucide-react'

interface ConfirmDialogProps {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

const ANIM_MS = 180

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [mounted, setMounted] = useState(false)
  const [closing, setClosing] = useState(false)

  useEffect(() => {
    if (open) {
      setMounted(true)
      setClosing(false)
      return
    }
    setClosing(true)
    const t = window.setTimeout(() => {
      setMounted(false)
      setClosing(false)
    }, ANIM_MS)
    return () => window.clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (!open || !mounted || closing) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, mounted, closing, onCancel])

  if (!mounted) return null

  const accent = danger ? '#ef4444' : 'var(--c-accent)'
  const phase = closing ? 'out' : 'in'

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4"
      style={{
        background: 'rgba(15, 23, 42, 0.45)',
        animation: `confirmBackdrop${phase === 'in' ? 'In' : 'Out'} ${ANIM_MS}ms ease both`,
      }}
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        className="w-full max-w-[400px] rounded-2xl overflow-hidden"
        style={{
          background: 'var(--c-surface)',
          border: '1px solid var(--c-border)',
          boxShadow: '0 24px 48px rgba(0,0,0,0.22)',
          animation: `confirmPanel${phase === 'in' ? 'In' : 'Out'} ${ANIM_MS}ms cubic-bezier(0.22, 1, 0.36, 1) both`,
        }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 px-5 pt-5 pb-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{
              background: danger ? 'rgba(239,68,68,0.1)' : 'rgba(0,174,142,0.1)',
              border: `1px solid ${danger ? 'rgba(239,68,68,0.2)' : 'rgba(0,174,142,0.2)'}`,
            }}
          >
            <AlertTriangle size={18} style={{ color: accent }} />
          </div>
          <div className="flex-1 min-w-0 pt-0.5">
            <h2
              id="confirm-dialog-title"
              className="text-[15px] font-bold leading-tight"
              style={{
                fontFamily: 'Red Hat Display, sans-serif',
                color: 'var(--c-text-1)',
                letterSpacing: '-0.01em',
              }}
            >
              {title}
            </h2>
            <p className="text-[13px] mt-1.5 leading-relaxed" style={{ color: 'var(--c-text-3)' }}>
              {message}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--c-text-3)' }}
            aria-label="Cerrar"
          >
            <X size={14} />
          </button>
        </div>

        <div
          className="flex items-center justify-end gap-2 px-5 py-4"
          style={{ borderTop: '1px solid var(--c-border)', background: 'var(--c-surface-2)' }}
        >
          <button
            type="button"
            onClick={onCancel}
            className="text-[12px] font-semibold px-3.5 py-2 rounded-lg"
            style={{
              background: 'var(--c-surface)',
              border: '1px solid var(--c-border)',
              color: 'var(--c-text-2)',
              cursor: 'pointer',
            }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="text-[12px] font-semibold px-3.5 py-2 rounded-lg text-white"
            style={{
              background: danger
                ? '#ef4444'
                : '#00ae8e',
              border: 'none',
              cursor: 'pointer',
              boxShadow: danger
                ? '0 3px 10px rgba(239,68,68,0.3)'
                : '0 3px 10px rgba(0,174,142,0.3)',
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
