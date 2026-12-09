/** The modal chooser for the demo engines that play on the rail. */
import { useRef, useState } from 'react'

import {
  MAX_SELECTED_DEMO_ENGINE_COUNT,
  type DemoEngineId,
} from '#pentix/core'

import { Modal } from '../../modal/Modal.tsx'
import {
  availableEngines,
  toggleEngineSelection,
} from './engineChoice.ts'

interface SelectDemoEnginesDialogProps {
  /** The engine ids the rail plays now, in slot order. */
  readonly selectedIds: readonly DemoEngineId[]
  /** The button that opened the dialog. Focus returns here on close. */
  readonly returnFocusTo: HTMLElement | null
  /** Applies the checked ids in checked order. */
  readonly onApply: (engineIds: readonly DemoEngineId[]) => void
  readonly onClose: () => void
}

/**
 * The engine chooser. The checked ids start in the current rail order, so the
 * checked order matches the rail position each engine will receive.
 */
export function SelectDemoEnginesDialog({
  selectedIds,
  returnFocusTo,
  onApply,
  onClose,
}: SelectDemoEnginesDialogProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const engines = availableEngines()
  const [selected, setSelected] =
    useState<readonly DemoEngineId[]>(selectedIds)

  function toggle(engineId: DemoEngineId): void {
    setSelected(toggleEngineSelection(selected, engineId))
  }

  return (
    <Modal
      titleId="demo-engines-title"
      cardClass="engine-choice__card"
      onClose={onClose}
      initialFocus={closeRef}
      returnFocusTo={returnFocusTo}
    >
      <div className="engine-choice__header">
        <h2 className="engine-choice__title" id="demo-engines-title">
          Demo engines
        </h2>
        <div className="engine-choice__actions">
          <button
            type="button"
            className="engine-choice__button engine-choice__button--primary"
            onClick={() => onApply(selected)}
          >
            Apply
          </button>
          <button
            ref={closeRef}
            type="button"
            className="engine-choice__button"
            onClick={onClose}
          >
            Cancel
          </button>
        </div>
      </div>
      <p className="engine-choice__hint">
        Choose up to {MAX_SELECTED_DEMO_ENGINE_COUNT} engines. The checked order
        sets the rail order.
      </p>
      <div className="engine-choice__scroll">
        {engines.map((engine) => {
          const checked = selected.includes(engine.id)
          return (
            <label className="engine-choice__row" key={engine.id}>
              <input
                type="checkbox"
                checked={checked}
                disabled={
                  !checked &&
                  selected.length >= MAX_SELECTED_DEMO_ENGINE_COUNT
                }
                onChange={() => toggle(engine.id)}
              />
              <span className="engine-choice__name">{engine.name}</span>
              <span
                className="engine-choice__info"
                role="img"
                tabIndex={0}
                title={engine.description}
                aria-label={`About ${engine.name}`}
                aria-description={engine.description}
                onClick={(event) => event.preventDefault()}
              >
                i
              </span>
            </label>
          )
        })}
      </div>
    </Modal>
  )
}
