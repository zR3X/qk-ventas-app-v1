import { useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { BookOpen, Layers } from 'lucide-react'
import Layout from '../../components/Layout'
import ThemeToggle from '../../components/ThemeToggle'
import CompactFileUpload from '../../components/CompactFileUpload'
import { BusinessFieldPanel } from '../precios/TablaBusinessField'
import { PreciosReferenciaPanel } from '../precios/TablaPreciosReferencia'
import { useAuthStore } from '../../stores/authStore'

type VistaArchivos = 'ysd549' | 'ysd499'

export default function Archivos() {
  const rol = useAuthStore(s => s.usuario?.rol)
  const puedeYsd = rol !== 'actualizador_simulacion'
  const puedeSubirYsd = rol === 'administrador' || rol === 'actualizador_precio'
  const [searchParams, setSearchParams] = useSearchParams()
  const [reload549, setReload549] = useState(0)
  const [reload499, setReload499] = useState(0)

  if (!puedeYsd) {
    return <Navigate to="/simulacion" replace />
  }

  const vistaParam = searchParams.get('vista')
  const vista: VistaArchivos = vistaParam === 'ysd499' ? 'ysd499' : 'ysd549'

  const setVista = (v: VistaArchivos) => {
    setSearchParams(v === 'ysd549' ? {} : { vista: v })
  }

  const tabs = [
    { id: 'ysd549' as const, label: 'YSD549', icon: BookOpen },
    { id: 'ysd499' as const, label: 'YSD499 · BF', icon: Layers },
  ]

  const pageToolbar = (
    <div className="flex flex-wrap items-center gap-3 px-5 py-2.5">
      <div className="flex-shrink-0 min-w-[120px]">
        <p className="text-[15px] font-bold leading-tight"
          style={{ fontFamily: 'Red Hat Display, sans-serif', color: 'var(--c-text-1)', letterSpacing: '-0.01em' }}>
          Archivos SAP
        </p>
        <p className="text-[11px] mt-0.5 toolbar-title-sub" style={{ color: 'var(--c-text-3)' }}>
          {vista === 'ysd549' ? 'YSD549 · Precios de referencia' : 'YSD499 · Business Field'}
        </p>
      </div>
      <div className="flex-1 min-w-0 flex justify-start sm:justify-center order-3 sm:order-none w-full sm:w-auto">
        <div className="flex rounded-lg overflow-hidden w-full sm:w-auto" style={{ border: '1px solid var(--c-border)' }}>
          {tabs.map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setVista(tab.id)}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 text-[12px] font-medium transition-colors"
              style={{
                background: vista === tab.id ? 'var(--c-accent)' : 'transparent',
                color: vista === tab.id ? '#fff' : 'var(--c-text-3)',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              <tab.icon size={13} />
              {tab.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
        <div className="w-px h-5 mx-0.5" style={{ background: 'var(--c-border)' }} />
        <ThemeToggle />
      </div>
    </div>
  )

  return (
    <Layout hideNavbar toolbar={pageToolbar}>
      {vista === 'ysd549' && (
        <PreciosReferenciaPanel
          embedded
          reloadToken={reload549}
          toolbarExtra={puedeSubirYsd ? (
            <CompactFileUpload
              endpoint="/archivos/ysd549"
              inputId="upload-ysd549"
              accent="#00ae8e"
              label="Subir YSD549"
              onDone={() => setReload549(n => n + 1)}
            />
          ) : undefined}
        />
      )}
      {vista === 'ysd499' && (
        <BusinessFieldPanel
          embedded
          reloadToken={reload499}
          toolbarExtra={puedeSubirYsd ? (
            <CompactFileUpload
              endpoint="/archivos/ysd499"
              inputId="upload-ysd499"
              accent="#00ae8e"
              label="Subir YSD499"
              onDone={() => setReload499(n => n + 1)}
            />
          ) : undefined}
        />
      )}
    </Layout>
  )
}
