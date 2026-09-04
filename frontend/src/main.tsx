import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

try {
  const url = new URL(window.location.href)
  if (url.searchParams.has('_r')) {
    url.searchParams.delete('_r')
    const clean = `${url.pathname}${url.search}${url.hash}`
    window.history.replaceState(null, '', clean)
  }
} catch { /* ignore */ }

createRoot(document.getElementById('root')!).render(
  <App />
)