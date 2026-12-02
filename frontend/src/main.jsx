import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { SiteSettingsProvider } from './context/SiteSettingsContext'
import { AppConfigProvider } from './context/AppConfigContext.jsx'
import LanguageProvider from './context/LanguageProvider.jsx'
import { reloadOnceForStaleChunk } from './utils/staleChunkReload.js'

// Vite fires this when a lazy chunk or its CSS from a previous deploy is gone. Reload once;
// if that was already tried, let the error reach RouteErrorBoundary's retry screen.
window.addEventListener('vite:preloadError', (event) => {
  if (reloadOnceForStaleChunk()) event.preventDefault()
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <LanguageProvider>
        <AppConfigProvider><SiteSettingsProvider><App /></SiteSettingsProvider></AppConfigProvider>
      </LanguageProvider>
    </BrowserRouter>
  </StrictMode>,
)
