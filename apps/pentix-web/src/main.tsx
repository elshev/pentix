/** React entrypoint that mounts the app into the #root element. */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import {
  clientLogEndpoint,
  configuredClientLogOrigin,
} from './logging/endpoint.ts'
import { createBrowserLogger } from './logging/logger.ts'

const logger = createBrowserLogger({
  endpoint: clientLogEndpoint(configuredClientLogOrigin()),
})

logger.info('Pentix web client started')

window.addEventListener('error', (event) => {
  logger.error('Uncaught browser error', event.error ?? event.message)
})

window.addEventListener('unhandledrejection', (event) => {
  logger.error('Unhandled promise rejection', event.reason)
})

window.addEventListener('pagehide', () => {
  void logger.flush()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
