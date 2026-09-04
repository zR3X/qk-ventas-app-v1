interface BrandMarkProps {
  /** light = texto oscuro (fondo claro); dark = texto blanco (sidebar / panel login) */
  variant?: 'light' | 'dark'
  /** sm = sidebar; md = genérico; lg = login */
  size?: 'sm' | 'md' | 'lg'
  showSubtitle?: boolean
  className?: string
}

const logoH: Record<NonNullable<BrandMarkProps['size']>, number> = {
  sm: 22,
  md: 26,
  lg: 36,
}

export default function BrandMark({
  variant = 'dark',
  size = 'md',
  showSubtitle = true,
  className = '',
}: BrandMarkProps) {
  const h = logoH[size]
  const titleColor = variant === 'dark' ? '#fff' : 'var(--c-text-1)'
  const subColor = variant === 'dark' ? 'rgba(255,255,255,0.42)' : 'var(--c-text-3)'
  const titleSize = size === 'lg' ? 16 : size === 'md' ? 13 : 12
  const subSize = size === 'lg' ? 11 : 10

  return (
    <div className={`flex flex-col items-start gap-1.5 min-w-0 ${className}`}>
      <img
        src="/logo-kao.png"
        alt="KAO"
        width={Math.round(h * (283 / 79))}
        height={h}
        style={{ height: h, width: 'auto', display: 'block', flexShrink: 0 }}
      />
      <div className="min-w-0 flex flex-col" style={{ gap: size === 'lg' ? 3 : 2 }}>
        <p
          className="font-bold truncate"
          style={{
            fontFamily: 'Red Hat Display, sans-serif',
            letterSpacing: '-0.02em',
            color: titleColor,
            fontSize: titleSize,
            lineHeight: 1.2,
            margin: 0,
          }}
        >
          QUIMI-KAO
        </p>
        {showSubtitle && (
          <p
            className="truncate"
            style={{
              color: subColor,
              fontSize: subSize,
              lineHeight: 1.25,
              margin: 0,
            }}
          >
            Ventas Precios
          </p>
        )}
      </div>
    </div>
  )
}
