/** The modal chooser for the demo engines that play on the rail. */
import { useRef, useState } from 'react'

import {
  MAX_SELECTED_DEMO_ENGINE_COUNT,
  type DemoEngineId,
} from '#pentix/core'

import { Modal } from '../../modal/Modal.tsx'
import {
  availableEngineGroups,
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
 * slot number beside a row matches the rail position the engine will receive.
 */
export function SelectDemoEnginesDialog({
  selectedIds,
  returnFocusTo,
  onApply,
  onClose,
}: SelectDemoEnginesDialogProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const groups = availableEngineGroups()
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
        {groups.map((group) => (
          <section className="engine-choice__group" key={group.provider}>
            <h3 className="engine-choice__provider">{group.provider}</h3>
            {group.engines.map((engine) => {
              const checked = selected.includes(engine.id)
              const slot = selected.indexOf(engine.id) + 1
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
                  <span className="engine-choice__name">
                    {engine.name}
                    <span className="engine-choice__row-provider">
                      {engine.provider}
                    </span>
                  </span>
                  {checked ? (
                    <span className="engine-choice__slot">Slot {slot}</span>
                  ) : null}
                  <span className="engine-choice__description">
                    {engine.description}
                  </span>
                </label>
              )
            })}
          </section>
        ))}
      </div>
    </Modal>
  )
}
