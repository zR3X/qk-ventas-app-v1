import { useEffect, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'

interface SuccessDialogProps {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  autoCloseMs?: number
  onClose: () => void
}

const CLOSE_MS = 220

export default function SuccessDialog({
  open,
  title,
  message,
  confirmLabel = 'Continuar',
  autoCloseMs,
  onClose,
}: SuccessDialogProps) {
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
    }, CLOSE_MS)
    return () => window.clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (!open || !autoCloseMs) return
    const t = window.setTimeout(onClose, autoCloseMs)
    return () => window.clearTimeout(t)
  }, [open, autoCloseMs, onClose])

  if (!mounted) return null

  const phase = closing ? 'out' : 'in'

  return (
    <div
      className={`fixed inset-0 z-[10000] flex items-center justify-center p-4 success-dialog-backdrop--${phase}`}
      style={{ background: 'rgba(15, 23, 42, 0.45)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="success-dialog-title"
        className={`w-full max-w-[360px] rounded-2xl overflow-hidden text-center success-dialog-panel--${phase}`}
        style={{
          background: 'var(--c-surface, #fff)',
          border: '1px solid var(--c-border, #d0d7de)',
          boxShadow: '0 24px 48px rgba(0,0,0,0.22)',
        }}
        onClick={e => e.stopPropagation()}
      >
        <div className="px-6 pt-8 pb-5">
          <div className="success-check-wrap" aria-hidden>
            <span className="success-check-ring" />
            <span className="success-check-ring success-check-ring--delay" />
            <div className="success-check-circle">
              <CheckCircle2 size={28} strokeWidth={2.25} className="success-check-icon" />
            </div>
          </div>
          <h2
            id="success-dialog-title"
            className="success-dialog-title text-[17px] font-bold leading-tight"
            style={{
              fontFamily: 'Red Hat Display, sans-serif',
              color: 'var(--c-text-1, #0d1117)',
              letterSpacing: '-0.02em',
            }}
          >
            {title}
          </h2>
          <p
            className="success-dialog-message text-[13px] mt-2 leading-relaxed"
            style={{ color: 'var(--c-text-3, #656d76)' }}
          >
            {message}
          </p>
        </div>
        <div className="px-6 pb-6">
          <button
            type="button"
            onClick={onClose}
            className="success-dialog-btn w-full text-[13px] font-bold py-2.5 rounded-lg text-white"
            style={{
              background: '#161b22',
              border: 'none',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(22, 27, 34, 0.2)',
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
