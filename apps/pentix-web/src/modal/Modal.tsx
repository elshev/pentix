/**
 * The one popup layer of the app. A popup renders through this view, so it is
 * modal by default: the page behind it keeps its state, and the game keeps no
 * key. The view moves focus in on open, keeps Tab inside the card, closes on
 * Escape, and returns focus to the opener on close.
 */
import { useEffect, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'

import { isTopModal, openModal } from './modalStore.ts'

/** The elements that take focus inside the card, in document order. */
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

interface ModalProps {
  /** The id of the heading that names the popup. */
  readonly titleId: string
  /** The card class that carries the skin of the popup. */
  readonly cardClass: string
  /** The popup content, in the order that the popup states it. */
  readonly children?: ReactNode
  /** Closes the popup on Escape. */
  readonly onClose: () => void
  /** The element that takes focus on open. The card otherwise takes it. */
  readonly initialFocus?: RefObject<HTMLElement | null>
  /**
   * The element that takes focus on close. The view otherwise restores the
   * element that had focus when it opened.
   */
  readonly returnFocusTo?: HTMLElement | null
  /**
   * Answers true when a close returns focus to the opener. A popup that
   * replaces its own stage answers false.
   */
  readonly restoreFocus?: () => boolean
}

/** The elements of the card that a Tab step can reach. */
function focusableElements(card: HTMLElement): readonly HTMLElement[] {
  return Array.from(card.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
}

export function Modal({
  titleId,
  cardClass,
  children,
  onClose,
  initialFocus,
  returnFocusTo,
  restoreFocus,
}: ModalProps) {
  const cardRef = useRef<HTMLDivElement>(null)
  // The key handler reads the latest close, focus, and restore values without a
  // new registration on every render. The registration runs once per mount, so
  // a render never changes the open order.
  const closeRef = useRef(onClose)
  const restoreRef = useRef(restoreFocus)
  const returnFocusRef = useRef(returnFocusTo)
  const initialFocusRef = useRef(initialFocus)

  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  useEffect(() => {
    restoreRef.current = restoreFocus
  }, [restoreFocus])

  useEffect(() => {
    returnFocusRef.current = returnFocusTo
  }, [returnFocusTo])

  useEffect(() => {
    initialFocusRef.current = initialFocus
  }, [initialFocus])

  useEffect(() => {
    const card = cardRef.current
    if (card === null) {
      return undefined
    }

    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : undefined
    const handle = openModal()
    const target =
      initialFocusRef.current?.current ?? focusableElements(card)[0] ?? card
    target.focus()

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        if (!isTopModal(handle.id)) {
          return
        }
        event.preventDefault()
        closeRef.current()
        return
      }

      if (event.key !== 'Tab') {
        return
      }

      const items = focusableElements(card)
      if (items.length === 0) {
        event.preventDefault()
        card.focus()
        return
      }

      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (!(active instanceof HTMLElement) || !card.contains(active)) {
        // A Tab from outside the card lands on the card edge, so a lost focus
        // never walks into the page behind the popup.
        event.preventDefault()
        const edge = event.shiftKey ? last : first
        edge.focus()
        return
      }
      if (event.shiftKey) {
        if (active === first || active === card) {
          event.preventDefault()
          last.focus()
        }
        return
      }
      if (active === last || active === card) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      handle.close()
      const returnsFocus = restoreRef.current?.() ?? true
      const focusTarget = returnFocusRef.current ?? previous
      if (returnsFocus && focusTarget?.isConnected === true) {
        focusTarget.focus()
      }
    }
  }, [])

  return (
    <div className="modal">
      <div
        ref={cardRef}
        className={`modal__card ${cardClass}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        {children}
      </div>
    </div>
  )
}
