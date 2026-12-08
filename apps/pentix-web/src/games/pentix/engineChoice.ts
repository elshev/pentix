/** The pure selection rules of the demo-engine chooser. */
import {
  MAX_SELECTED_DEMO_ENGINE_COUNT,
  demoEngineRegistry,
  isSelectableDemoEngineId,
  type DemoEngineId,
  type DemoEngineSummary,
} from '#pentix/core'

/** One provider's engines, in catalog order. */
export interface ProviderGroup {
  readonly provider: string
  readonly engines: readonly DemoEngineSummary[]
}

/** Returns the rail choices grouped by provider, in catalog order. */
export function availableEngineGroups(): readonly ProviderGroup[] {
  const groups = new Map<string, DemoEngineSummary[]>()
  for (const engine of demoEngineRegistry.summaries()) {
    if (!isSelectableDemoEngineId(engine.id)) {
      continue
    }
    const engines = groups.get(engine.provider) ?? []
    engines.push(engine)
    groups.set(engine.provider, engines)
  }

  return [...groups].map(([provider, engines]) => ({ provider, engines }))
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
