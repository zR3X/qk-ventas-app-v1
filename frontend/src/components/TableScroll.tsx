import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'

interface TableScrollProps {
  children: ReactNode
  className?: string
  style?: CSSProperties
  axes?: 'x' | 'xy'
  /** Cambia cuando el ancho del contenido puede haber cambiado (p. ej. columnas visibles). */
  syncKey?: string | number
}

export default function TableScroll({
  children,
  className = '',
  style,
  axes = 'x',
  syncKey,
}: TableScrollProps) {
  const topRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const spacerRef = useRef<HTMLDivElement>(null)
  const syncing = useRef(false)

  useEffect(() => {
    const top = topRef.current
    const body = bodyRef.current
    const spacer = spacerRef.current
    if (!top || !body || !spacer) return

    let raf = 0
    const syncWidth = () => {
      const content = body.firstElementChild as HTMLElement | null
      const width = content ? content.scrollWidth : body.scrollWidth
      spacer.style.width = `${width}px`
      const needsScroll = body.scrollWidth > body.clientWidth + 1
      top.style.display = needsScroll ? 'block' : 'none'
      if (!needsScroll) top.scrollLeft = 0
    }

    const scheduleSync = () => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        syncWidth()
      })
    }

    const onTopScroll = () => {
      if (syncing.current) return
      syncing.current = true
      body.scrollLeft = top.scrollLeft
      syncing.current = false
    }

    const onBodyScroll = () => {
      if (syncing.current) return
      syncing.current = true
      top.scrollLeft = body.scrollLeft
      syncing.current = false
    }

    top.addEventListener('scroll', onTopScroll, { passive: true })
    body.addEventListener('scroll', onBodyScroll, { passive: true })

    const ro = new ResizeObserver(scheduleSync)
    ro.observe(body)
    const content = body.firstElementChild
    if (content) ro.observe(content)

    syncWidth()
    const t = window.setTimeout(syncWidth, 0)

    return () => {
      top.removeEventListener('scroll', onTopScroll)
      body.removeEventListener('scroll', onBodyScroll)
      ro.disconnect()
      window.clearTimeout(t)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [syncKey])

  return (
    <div
      className={`table-scroll-wrap ${className}`.trim()}
      style={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        ...style,
      }}
    >
      <div
        ref={topRef}
        className="table-scroll-top"
        aria-hidden
        style={{
          overflowX: 'auto',
          overflowY: 'hidden',
          flexShrink: 0,
          display: 'none',
        }}
      >
        <div ref={spacerRef} style={{ height: 1, pointerEvents: 'none' }} />
      </div>
      <div
        ref={bodyRef}
        className={axes === 'xy' ? 'table-scroll-body table-scroll-body--xy' : 'table-scroll-body'}
        style={
          axes === 'xy'
            ? { overflow: 'auto', flex: 1, minHeight: 0 }
            : { overflowX: 'auto', overflowY: 'visible' }
        }
      >
        {children}
      </div>
    </div>
  )
}
