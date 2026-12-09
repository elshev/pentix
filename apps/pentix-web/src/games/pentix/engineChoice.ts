/** The pure selection rules of the demo-engine chooser. */
import {
  MAX_SELECTED_DEMO_ENGINE_COUNT,
  demoEngineRegistry,
  isSelectableDemoEngineId,
  type DemoEngineId,
  type DemoEngineSummary,
} from '#pentix/core'

/** Returns the rail choices in catalog order. */
export function availableEngines(): readonly DemoEngineSummary[] {
  return demoEngineRegistry
    .summaries()
    .filter((engine) => isSelectableDemoEngineId(engine.id))
}

/**
 * Toggles one engine while keeping the checked ids in checked order. The
 * current rail order stays first, and a new engine joins the end. A thirteenth
 * id is ignored.
 */
export function toggleEngineSelection(
  selected: readonly DemoEngineId[],
  engineId: DemoEngineId,
): readonly DemoEngineId[] {
  if (selected.includes(engineId)) {
    return selected.filter((id) => id !== engineId)
  }

  if (selected.length >= MAX_SELECTED_DEMO_ENGINE_COUNT) {
    return selected
  }

  return [...selected, engineId]
}
