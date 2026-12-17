/**
 * The built-in demo-engine catalog: one module per engine, in rail order.
 *
 * Every engine module in this folder is named `<engine-id>-demo-engine.ts` and
 * exports `id`, `name`, `description`, `provider`, and `plan`. Adding an engine
 * takes three edits: one new module under this folder, one named export in this
 * file, and one line in `builtInDemoEngines`. The browser client reads the
 * registry, so it needs no edit.
 */
import {
  DEFAULT_DEMO_ENGINE_ID,
  DemoEngineRegistry,
} from '../demo-engine.js'
import type { DemoEngine, DemoEngineId } from '../demo-engine.js'
import * as chatGpt6LunaExtraHigh from './chat-gpt-6-luna-extra-high-demo-engine.js'
import * as claudeOpus55Extra from './claude-opus-5-5-extra-demo-engine.js'
import * as claudeSonnet55Extra from './claude-sonnet-5-5-extra-demo-engine.js'
import * as deepseekV4Flash1107Max from './deepseek-v4-flash-1107-max-demo-engine.js'
import * as deepseekV4ProMax from './deepseek-v4-pro-max-demo-engine.js'
import * as delphi5 from './delphi5-demo-engine.js'
import * as gemini4ArgonHigh from './gemini-4-argon-high-demo-engine.js'
import * as glm53FlashExtra from './glm-5-3-flash-extra-demo-engine.js'
import * as glm53Max from './glm-5-3-max-demo-engine.js'
import * as kimiK31ProMax from './kimi-k3-1-pro-max-demo-engine.js'
import * as mimoV26ProMax from './mimo-v2-6-pro-max-demo-engine.js'
import * as minimaxM31FlashExtra from './minimax-m3-1-flash-extra-demo-engine.js'
import * as minimaxM4Xhigh from './minimax-m4-xhigh-demo-engine.js'
import * as pentix from './pentix-demo-engine.js'
import * as qwen4MaxXhigh from './qwen-4-max-xhigh-demo-engine.js'
import * as random from './random-demo-engine.js'

/** The most demo engines a player may put on the rail. */
export const MAX_SELECTED_DEMO_ENGINE_COUNT = 12

/** The number of demo engines the default rail holds. */
export const DEFAULT_DEMO_ENGINE_COUNT = 4

/** The two engines that the rail never offers. */
const NON_SELECTABLE_ENGINE_IDS: readonly DemoEngineId[] = Object.freeze([
  'pentix',
  'random',
])

export const delphi5DemoEngine: DemoEngine = delphi5
export const randomDemoEngine: DemoEngine = random
export const claudeOpus55ExtraDemoEngine: DemoEngine = claudeOpus55Extra
export const claudeSonnet55ExtraDemoEngine: DemoEngine = claudeSonnet55Extra
export const deepseekV4Flash1107MaxDemoEngine: DemoEngine =
  deepseekV4Flash1107Max
export const deepseekV4ProMaxDemoEngine: DemoEngine = deepseekV4ProMax
export const glm53FlashExtraDemoEngine: DemoEngine = glm53FlashExtra
export const minimaxM31FlashExtraDemoEngine: DemoEngine = minimaxM31FlashExtra
export const chatGpt6LunaExtraHighDemoEngine: DemoEngine = chatGpt6LunaExtraHigh
export const gemini4ArgonHighDemoEngine: DemoEngine = gemini4ArgonHigh
export const glm53MaxDemoEngine: DemoEngine = glm53Max
export const kimiK31ProMaxDemoEngine: DemoEngine = kimiK31ProMax
export const mimoV26ProMaxDemoEngine: DemoEngine = mimoV26ProMax
export const minimaxM4XhighDemoEngine: DemoEngine = minimaxM4Xhigh
export const qwen4MaxXhighDemoEngine: DemoEngine = qwen4MaxXhigh
export const pentixDemoEngine: DemoEngine = pentix

/** Every built-in engine, in registration order. */
export const builtInDemoEngines: readonly DemoEngine[] = Object.freeze([
  delphi5DemoEngine,
  randomDemoEngine,
  claudeOpus55ExtraDemoEngine,
  claudeSonnet55ExtraDemoEngine,
  deepseekV4Flash1107MaxDemoEngine,
  deepseekV4ProMaxDemoEngine,
  glm53FlashExtraDemoEngine,
  minimaxM31FlashExtraDemoEngine,
  chatGpt6LunaExtraHighDemoEngine,
  gemini4ArgonHighDemoEngine,
  glm53MaxDemoEngine,
  kimiK31ProMaxDemoEngine,
  mimoV26ProMaxDemoEngine,
  minimaxM4XhighDemoEngine,
  qwen4MaxXhighDemoEngine,
  pentixDemoEngine,
])

/** The application registry containing the built-in demo engines. */
export const demoEngineRegistry = new DemoEngineRegistry()
for (const engine of builtInDemoEngines) {
  demoEngineRegistry.register(engine)
}

/** Returns a registered demo engine, defaulting to the classic heuristic. */
export function getDemoEngine(
  id: DemoEngineId = DEFAULT_DEMO_ENGINE_ID,
): DemoEngine {
  return demoEngineRegistry.get(id)
}

/** The settings shape that the rail selection helpers read. */
export interface DemoEngineSettings {
  readonly game?: {
    readonly demoEngines?: readonly DemoEngineId[]
  }
}

/** Returns every engine the rail may offer, in registration order. */
function availableDemoEngines(
  registry: DemoEngineRegistry = demoEngineRegistry,
): readonly DemoEngine[] {
  return registry
    .list()
    .filter((engine) => !NON_SELECTABLE_ENGINE_IDS.includes(engine.id))
}

/** Returns true when the rail may offer the engine id. */
export function isSelectableDemoEngineId(id: DemoEngineId): boolean {
  return availableDemoEngines().some((engine) => engine.id === id)
}

/** Returns every engine id the rail may offer, in registration order. */
export function demoEngineAvailableIds(): readonly DemoEngineId[] {
  return Object.freeze(availableDemoEngines().map((engine) => engine.id))
}

/** Returns the default selection of one registry. */
function defaultIdsForRegistry(
  registry: DemoEngineRegistry,
): readonly DemoEngineId[] {
  const available = availableDemoEngines(registry)
  const selected: DemoEngineId[] = []
  const providers = new Set<string>()

  for (const engine of available) {
    if (providers.has(engine.provider)) {
      continue
    }
    providers.add(engine.provider)
    selected.push(engine.id)
  }

  for (const engine of available) {
    if (!selected.includes(engine.id)) {
      selected.push(engine.id)
    }
  }

  return Object.freeze(selected.slice(0, DEFAULT_DEMO_ENGINE_COUNT))
}

/**
 * Returns the default rail selection. It keeps one engine per provider first,
 * then fills the remaining slots in registration order, up to the default count.
 */
export function defaultDemoEngineIds(): readonly DemoEngineId[] {
  return defaultIdsForRegistry(demoEngineRegistry)
}

/**
 * Returns the usable rail selection of one settings document. An absent field
 * reads the default. Unknown, main-board, random, repeated, and excess ids are
 * dropped.
 */
export function normalizeDemoEngineIds(
  settings: DemoEngineSettings,
  registry: DemoEngineRegistry = demoEngineRegistry,
): readonly DemoEngineId[] {
  const stored = settings.game?.demoEngines
  if (stored === undefined) {
    return defaultIdsForRegistry(registry)
  }

  const available = new Set(
    availableDemoEngines(registry).map((engine) => engine.id),
  )
  const selected: DemoEngineId[] = []
  for (const id of stored) {
    if (!available.has(id) || selected.includes(id)) {
      continue
    }
    selected.push(id)
    if (selected.length === MAX_SELECTED_DEMO_ENGINE_COUNT) {
      break
    }
  }

  return Object.freeze(selected)
}
