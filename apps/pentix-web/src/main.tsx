/** React entrypoint that mounts the app into the #root element. */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { clientLogger } from './logging/clientLogger.ts'

clientLogger.info('Pentix web client started')

window.addEventListener('error', (event) => {
  clientLogger.error('Uncaught browser error', event.error ?? event.message)
})

window.addEventListener('unhandledrejection', (event) => {
  clientLogger.error('Unhandled promise rejection', event.reason)
})

window.addEventListener('pagehide', () => {
  void clientLogger.flush()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
