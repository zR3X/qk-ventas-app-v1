import Sidebar from './Sidebar'
import Navbar from './Navbar'

interface LayoutProps {
  children: React.ReactNode
  actions?: React.ReactNode
}

export default function Layout({ children, actions }: LayoutProps) {

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--c-bg)' }}>
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <Navbar />

        {/* Actions bar — only shown when actions are provided */}
        {actions && (
          <div
            className="flex items-center justify-end gap-2 px-6 py-2.5 flex-shrink-0"
            style={{
              borderBottom: '1px solid var(--c-border)',
              background: 'var(--c-surface)',
            }}
          >
            <div className="flex items-center gap-2">{actions}</div>
          </div>
        )}

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto">
          <div className="p-6 page-enter">
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
