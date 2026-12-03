import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { SiteSettingsProvider } from './context/SiteSettingsContext'
import { AppConfigProvider } from './context/AppConfigContext.jsx'
import LanguageProvider from './context/LanguageProvider.jsx'
import { reloadOnceForStaleChunk } from './utils/staleChunkReload.js'

// Vite fires this when a lazy chunk or its CSS from a previous deploy is gone. Reload once.
// The error is not swallowed: RouteErrorBoundary shows a loading state while the reload is
// pending and the chunk retry screen if the page is still here afterwards.
window.addEventListener('vite:preloadError', () => {
  reloadOnceForStaleChunk()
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
