import type { PluginArgument, PluginCommand, PluginManifest, PluginPreference } from './types'

export type PreferenceValue = string | boolean
export type PreferenceValues = Record<string, PreferenceValue>

export type PreferenceScope = {
  values: PreferenceValues
  commands: Record<string, PreferenceValues>
}

export type PreferenceStore = {
  version: 1
  plugins: Record<string, PreferenceScope>
}

export type PreferenceStores = {
  normal: PreferenceStore
  secure: PreferenceStore
}

export function emptyPreferenceStore(): PreferenceStore {
  return { version: 1, plugins: {} }
}

function isPreferenceValue(value: unknown): value is PreferenceValue {
  return typeof value === 'string' || typeof value === 'boolean'
}

function cleanValues(input: unknown): PreferenceValues {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return {}
  const out: PreferenceValues = {}
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (isPreferenceValue(value)) out[key] = value
  }
  return out
}

function cleanStore(input: unknown): PreferenceStore {
  const out = emptyPreferenceStore()
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return out
  const plugins = (input as { plugins?: unknown }).plugins
  if (typeof plugins !== 'object' || plugins === null || Array.isArray(plugins)) return out
  for (const [id, raw] of Object.entries(plugins as Record<string, unknown>)) {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) continue
    const scope = raw as { values?: unknown; commands?: unknown }
    const commands: Record<string, PreferenceValues> = {}
    if (typeof scope.commands === 'object' && scope.commands !== null && !Array.isArray(scope.commands)) {
      for (const [name, values] of Object.entries(scope.commands as Record<string, unknown>)) {
        commands[name] = cleanValues(values)
      }
    }
    out.plugins[id] = { values: cleanValues(scope.values), commands }
  }
  return out
}

export function parsePreferenceStore(raw: string | null): PreferenceStore {
  if (!raw) return emptyPreferenceStore()
  try {
    return cleanStore(JSON.parse(raw))
  } catch {
    return emptyPreferenceStore()
  }
}

export function serializePreferenceStore(store: PreferenceStore): string {
  return `${JSON.stringify(store, null, 2)}\n`
}

export function isSecurePreference(definition: Pick<PluginArgument, 'type'>): boolean {
  return definition.type === 'password'
}

export function preferenceDefinitions(
  manifest: Pick<PluginManifest, 'preferences'>,
  command?: Pick<PluginCommand, 'preferences'>,
): PluginPreference[] {
  const merged = new Map<string, PluginPreference>()
  for (const item of manifest.preferences ?? []) merged.set(item.name, item)
  for (const item of command?.preferences ?? []) merged.set(item.name, item)
  return [...merged.values()]
}

export function scopedValues(store: PreferenceStore, pluginId: string, commandName?: string | null): PreferenceValues {
  const scope = store.plugins[pluginId]
  if (!scope) return {}
  return { ...scope.values, ...(commandName ? (scope.commands[commandName] ?? {}) : {}) }
}

export function withScopedValue(
  store: PreferenceStore,
  pluginId: string,
  commandName: string | null,
  name: string,
  value: PreferenceValue,
): PreferenceStore {
  const scope = store.plugins[pluginId] ?? { values: {}, commands: {} }
  const next: PreferenceScope = commandName
    ? {
        values: scope.values,
        commands: {
          ...scope.commands,
          [commandName]: { ...(scope.commands[commandName] ?? {}), [name]: value },
        },
      }
    : { values: { ...scope.values, [name]: value }, commands: scope.commands }
  return { version: 1, plugins: { ...store.plugins, [pluginId]: next } }
}
