/**
 * The one loading state of the app. A caller starts a load and receives the
 * function that ends it. The overlay shows while the count is above zero, and
 * the first message of a run of loads stays for that run.
 */
export interface LoadingSnapshot {
  readonly isLoading: boolean
  readonly message: string
}

const listeners = new Set<() => void>()

let loadCount = 0
let currentMessage = ''
let snapshot: LoadingSnapshot = Object.freeze({
  isLoading: false,
  message: '',
})

function publish(): void {
  snapshot = Object.freeze({
    isLoading: loadCount > 0,
    message: loadCount > 0 ? currentMessage : '',
  })
  for (const listener of listeners) {
    listener()
  }
}

/** Starts one load and answers its stop function. A repeated stop does nothing. */
export function beginLoading(message: string): () => void {
  if (loadCount === 0) {
    currentMessage = message
  }
  loadCount += 1
  publish()

  let stopped = false
  return () => {
    if (stopped || loadCount === 0) {
      return
    }

    stopped = true
    loadCount -= 1
    publish()
  }
}

/** Registers one snapshot listener and answers its unsubscribe function. */
export function subscribeLoading(listener: () => void): () => void {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

/** Returns the current loading state. */
export function loadingSnapshot(): LoadingSnapshot {
  return snapshot
}
