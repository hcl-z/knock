import { isSecurePreference, scopedValues, withScopedValue, type PreferenceValue } from '../plugins/preferences'
import type { LoadedPlugin } from '../plugins/loader'
import type { PluginPreference } from '../plugins/types'
import {
  actionsOpen,
  dockOpen,
  preferenceStores,
  plugins,
  resetLauncher,
  settingsPage,
  settingsTab,
  showLauncher,
  showToast,
  view,
  visible,
} from './state'
import { savePreferenceStores } from './data'
import type { SettingsPage, SettingsScope } from './types'

export function settingsScopes(plugin: LoadedPlugin): SettingsScope[] {
  const manifest = plugin.package.manifest
  const scopes: SettingsScope[] = []
  const pluginDefinitions = manifest.preferences ?? []
  if (pluginDefinitions.length > 0) {
    scopes.push({ key: 'plugin', title: '插件', commandName: null, definitions: pluginDefinitions })
  }
  for (const command of manifest.commands) {
    const definitions = command.preferences ?? []
    if (definitions.length > 0) {
      scopes.push({
        key: `command:${command.name}`,
        title: `命令：${command.title}`,
        commandName: command.name,
        definitions,
      })
    }
  }
  return scopes
}

export function draftValues(
  definitions: PluginPreference[],
  stored: Record<string, string | boolean>,
): Record<string, PreferenceValue> {
  const values: Record<string, PreferenceValue> = {}
  for (const definition of definitions) {
    const value = stored[definition.name]
    if (definition.type === 'checkbox') {
      values[definition.name] = typeof value === 'boolean' ? value : typeof definition.default === 'boolean' ? definition.default : false
    } else if (definition.type === 'dropdown') {
      values[definition.name] =
        typeof value === 'string'
          ? value
          : typeof definition.default === 'string'
            ? definition.default
            : (definition.data?.[0]?.value ?? '')
    } else {
      values[definition.name] = typeof value === 'string' ? value : typeof definition.default === 'string' ? definition.default : ''
    }
  }
  return values
}

export type PluginPreferenceEntry = {
  key: string
  plugin: LoadedPlugin
  definition: PluginPreference
  value: () => string | boolean
  onChange: (value: string | boolean) => void
}

export function pluginPreferenceEntries(): PluginPreferenceEntry[] {
  const entries: PluginPreferenceEntry[] = []
  for (const plugin of plugins()) {
    const manifest = plugin.package.manifest
    const definitions = manifest.preferences ?? []
    const id = manifest.id
    for (const definition of definitions) {
      entries.push({
        key: `${id}:${definition.name}`,
        plugin,
        definition,
        value: () => {
          const stored = {
            ...scopedValues(preferenceStores().normal, id, null),
            ...scopedValues(preferenceStores().secure, id, null),
          }
          const value = stored[definition.name]
          if (typeof value === 'string' || typeof value === 'boolean') return value
          if (typeof definition.default === 'string' || typeof definition.default === 'boolean') return definition.default
          if (definition.type === 'checkbox') return false
          if (definition.type === 'dropdown') return definition.data?.[0]?.value ?? ''
          return ''
        },
        onChange: (value) => setPluginPreference(`${id}:${definition.name}`, value),
      })
    }
  }
  return entries
}

export function setPluginPreference(fieldName: string, value: string | boolean) {
  const colon = fieldName.indexOf(':')
  if (colon <= 0) return
  const id = fieldName.slice(0, colon)
  const key = fieldName.slice(colon + 1)
  const plugin = plugins().find((item) => item.package.manifest.id === id)
  const definition = (plugin?.package.manifest.preferences ?? []).find((item) => item.name === key)
  const stores = preferenceStores()
  const next = isSecurePreference(definition ?? { type: 'text' })
    ? { normal: stores.normal, secure: withScopedValue(stores.secure, id, null, key, value) }
    : { normal: withScopedValue(stores.normal, id, null, key, value), secure: stores.secure }
  preferenceStores.set(next)
  void savePreferenceStores(next)
}

export function openGeneralSettings() {
  actionsOpen.set(false)
  dockOpen.set(false)
  settingsPage.set(null)
  settingsTab.set('general')
  if (!visible()) {
    resetLauncher()
    showLauncher()
  }
  view.set('settings')
}

export function openSettings(plugin: LoadedPlugin) {
  const scopes = settingsScopes(plugin)
  if (scopes.length === 0) {
    showToast('这个插件没有可配置的偏好')
    return
  }
  const id = plugin.package.manifest.id
  const stores = preferenceStores()
  const draft: Record<string, Record<string, PreferenceValue>> = {}
  for (const scope of scopes) {
    const stored = {
      ...scopedValues(stores.normal, id, scope.commandName),
      ...scopedValues(stores.secure, id, scope.commandName),
    }
    draft[scope.key] = draftValues(scope.definitions, stored)
  }
  actionsOpen.set(false)
  dockOpen.set(false)
  if (!visible()) {
    resetLauncher()
    showLauncher()
  }
  settingsPage.set({ plugin, scopes, draft, error: null })
  view.set('settings')
}

export function setDraftValue(scopeKey: string, name: string, value: PreferenceValue) {
  const page = settingsPage()
  if (!page) return
  settingsPage.set({
    ...page,
    draft: { ...page.draft, [scopeKey]: { ...(page.draft[scopeKey] ?? {}), [name]: value } },
    error: null,
  })
}

export function closeSettings() {
  settingsPage.set(null)
  view.set('launcher')
}

export async function saveSettings() {
  const page = settingsPage()
  if (!page) return
  const id = page.plugin.package.manifest.id
  let normal = preferenceStores().normal
  let secure = preferenceStores().secure
  for (const scope of page.scopes) {
    const values = page.draft[scope.key] ?? {}
    for (const definition of scope.definitions) {
      const value = values[definition.name]
      if (value === undefined) continue
      if (isSecurePreference(definition)) secure = withScopedValue(secure, id, scope.commandName, definition.name, value)
      else normal = withScopedValue(normal, id, scope.commandName, definition.name, value)
    }
  }
  try {
    await savePreferenceStores({ normal, secure })
  } catch (error) {
    settingsPage.set({ ...page, error: `保存失败：${String(error)}` })
    return
  }
  settingsPage.set(null)
  view.set('launcher')
  showToast('设置已保存')
}
