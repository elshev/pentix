/** The app-wide loading layer: one message and one spinner over the page. */
import { useSyncExternalStore } from 'react'

import { loadingSnapshot, subscribeLoading } from './loadingStore.ts'

export function LoadingOverlay() {
  const { isLoading, message } = useSyncExternalStore(
    subscribeLoading,
    loadingSnapshot,
  )

  if (!isLoading) {
    return null
  }

  return (
    <div
      className="loading-overlay"
      role="status"
      aria-live="polite"
    >
      <div className="loading-overlay__card">
        <span className="loading-overlay__spinner" aria-hidden="true" />
        <p className="loading-overlay__message">{message}</p>
      </div>
    </div>
  )
}
