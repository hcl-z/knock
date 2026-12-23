import { readFile, writeFile, stat as fsStat, readdir, rmdir, unlink as fsUnlink } from 'fs/promises'
import { join } from 'path'
import type { CommandRecord } from '../plugins/command-index'
import { buildCommandIndex } from '../plugins/command-index'
import type { LoadedPlugin } from '../plugins/loader'
import { emptyPreferenceStore, parsePreferenceStore, scopedValues, serializePreferenceStore, withScopedValue, type PreferenceStores } from '../plugins/preferences'
import { parseUsage, serializeUsage, type UsageStore } from '../plugins/usage'
import { DEFAULT_APP_SETTINGS, parseAppSettings, serializeAppSettings, type AppSettings } from '../app-settings'
import { resolvePreferences } from '../plugins/runtime'
import { serializeNshCapabilities } from '../plugins/nsh-caps'
import { loadInstalledApps } from '../apps'
import { homedir } from 'os'
import process from 'process'
import { appInfo, colorScheme } from 'nsh'
import type { JsonValue, PluginArgument, PluginInput, PluginPreference } from '../plugins/types'
import { keychainGet, keychainSet } from './native-extras'
import {
  appSettings,
  appSettingsFile,
  apps,
  dataRoot,
  log,
  plugins,
  preferenceStores,
  preferencesFile,
  securePreferencesFile,
  usage,
  usageFile,
} from './state'

export async function removeTree(path: string) {
  const info = await fsStat(path).catch(() => null)
  if (!info) return
  if (info.isDirectory()) {
    for (const name of await readdir(path)) await removeTree(join(path, name))
    await rmdir(path).catch(() => {})
    return
  }
  await fsUnlink(path).catch(() => {})
}

export async function loadApps() {
  const count = await loadInstalledApps({
    dataDir: dataRoot,
    onUpdate: (list) => apps.set(list),
  })
  log(`应用 ${count} 个`)
}

export async function loadPreferenceStores() {
  const [normalRaw, secureRaw] = await Promise.all([
    preferencesFile ? readFile(preferencesFile, 'utf8').catch(() => null) : null,
    securePreferencesFile ? readFile(securePreferencesFile, 'utf8').catch(() => null) : null,
  ])
  preferenceStores.set({
    normal: parsePreferenceStore(typeof normalRaw === 'string' ? normalRaw : null),
    secure: parsePreferenceStore(typeof secureRaw === 'string' ? secureRaw : null),
  })
}

function secureAccount(commandName: string | null, name: string): string {
  return `pref:${commandName ?? ''}:${name}`
}

export async function savePreferenceStores(next: PreferenceStores) {
  preferenceStores.set(next)
  if (preferencesFile) await writeFile(preferencesFile, serializePreferenceStore(next.normal))
  let keychainOk = true
  for (const [pluginId, scope] of Object.entries(next.secure.plugins)) {
    for (const [name, value] of Object.entries(scope.values)) {
      try {
        await keychainSet(`knock:${pluginId}`, secureAccount(null, name), String(value))
      } catch {
        keychainOk = false
      }
    }
    for (const [commandName, values] of Object.entries(scope.commands)) {
      for (const [name, value] of Object.entries(values)) {
        try {
          await keychainSet(`knock:${pluginId}`, secureAccount(commandName, name), String(value))
        } catch {
          keychainOk = false
        }
      }
    }
  }
  if (securePreferencesFile) {
    await writeFile(
      securePreferencesFile,
      serializePreferenceStore(keychainOk ? emptyPreferenceStore() : next.secure),
    )
  }
}

export async function hydrateSecurePreferences(pluginList: LoadedPlugin[]) {
  const stores = preferenceStores()
  let secure = stores.secure
  let changed = false
  for (const plugin of pluginList) {
    const manifest = plugin.package.manifest
    const scopes: { commandName: string | null; definitions: PluginPreference[] }[] = [
      { commandName: null, definitions: manifest.preferences ?? [] },
      ...manifest.commands.map((command) => ({ commandName: command.name, definitions: command.preferences ?? [] })),
    ]
    for (const scope of scopes) {
      for (const definition of scope.definitions) {
        if (definition.type !== 'password') continue
        const account = secureAccount(scope.commandName, definition.name)
        let value: string | null = null
        try {
          value = await keychainGet(`knock:${manifest.id}`, account)
        } catch {
          value = null
        }
        const legacy = scopedValues(stores.secure, manifest.id, scope.commandName)[definition.name]
        if (value === null && typeof legacy === 'string') {
          try {
            await keychainSet(`knock:${manifest.id}`, account, legacy)
          } catch {}
          value = legacy
        }
        if (typeof value === 'string') {
          if (scopedValues(secure, manifest.id, scope.commandName)[definition.name] !== value) {
            secure = withScopedValue(secure, manifest.id, scope.commandName, definition.name, value)
            changed = true
          }
        }
      }
    }
  }
  if (changed) preferenceStores.set({ ...stores, secure })
}

export async function forgetPluginPreferences(pluginId: string) {
  const stores = preferenceStores()
  const normal = { ...stores.normal, plugins: { ...stores.normal.plugins } }
  const secure = { ...stores.secure, plugins: { ...stores.secure.plugins } }
  delete normal.plugins[pluginId]
  delete secure.plugins[pluginId]
  await savePreferenceStores({ normal, secure })
}

export async function loadUsage() {
  const raw = usageFile ? await readFile(usageFile, 'utf8').catch(() => null) : null
  usage.set(parseUsage(typeof raw === 'string' ? raw : null))
}

export function storedPreferenceValues(plugin: LoadedPlugin, commandName: string): Record<string, string | boolean> {
  const id = plugin.package.manifest.id
  const stores = preferenceStores()
  return {
    ...scopedValues(stores.normal, id, commandName),
    ...scopedValues(stores.secure, id, commandName),
  }
}

export function commandRecords(): { record: CommandRecord; plugin: LoadedPlugin }[] {
  const index = buildCommandIndex(
    plugins()
      .filter((plugin) => isPluginEnabled(plugin.package.manifest.id))
      .map((plugin) => ({
      id: plugin.package.manifest.id,
      name: plugin.package.manifest.title,
      version: plugin.package.manifest.version,
      build: plugin.package.manifest.build,
      icon: plugin.package.manifest.icon,
      manifestPath: plugin.package.manifestPath,
      source: plugin.package.source,
      enabled: true,
      installedAt: plugin.package.installedAt,
      commands: plugin.package.manifest.commands,
    })),
    { platform: process.platform },
  )
  const byId = new Map(plugins().map((plugin) => [plugin.package.manifest.id, plugin]))
  return index.flatMap((record) => {
    const plugin = byId.get(record.pluginId)
    return plugin ? [{ record, plugin }] : []
  })
}

export type BuildConfigOptions = {
  input?: PluginInput
  launchContext?: Record<string, JsonValue>
  background?: boolean
  entryKey?: string
  events?: { name: string; data: JsonValue }[]
  launchType?: string
}

function homeDirectory(): string {
  try {
    return homedir()
  } catch {
    return process.env.HOME ?? process.env.USERPROFILE ?? ''
  }
}

export function environmentParams(plugin: LoadedPlugin, options: { background?: boolean; launchType?: string } = {}) {
  const background = options.background === true
  return {
    platform: process.platform,
    appearance: colorScheme(),
    version: appInfo().version ?? '',
    isDevelopment: plugin.dev !== undefined,
    launchType: options.launchType ?? (background ? 'background' : 'user'),
    homeDir: homeDirectory(),
  }
}

export function buildConfig(
  plugin: LoadedPlugin,
  record: CommandRecord,
  source: string,
  arguments_: Record<string, string | boolean>,
  nonce: number,
  options: BuildConfigOptions = {},
) {
  const manifest = plugin.package.manifest
  const preferences = resolvePreferences(manifest, record.command, storedPreferenceValues(plugin, record.command.name))
  const background = options.background === true
  const capabilities = serializeNshCapabilities(manifest.capabilities, { mode: record.mode, background })
  const entryKey = options.entryKey ?? record.command.name
  const assets: Record<string, string> = {}
  if (plugin.dev) {
    assets.assetsUrl = `${plugin.dev.url}/t/${plugin.dev.token}/r/${plugin.dev.revision}/assets/${entryKey}/`
  } else if (plugin.packageDir) {
    assets.assetsDir = join(plugin.packageDir, 'assets', entryKey)
  }
  const events = [{ name: 'enter', data: null }, ...(options.events ?? [])]
  return JSON.stringify({
    source,
    caps: capabilities,
    appId: manifest.id,
    pluginDir: plugin.dir || null,
    nonce,
    ...assets,
    events,
    params: {
      pluginId: manifest.id,
      commandName: record.command.name,
      mode: record.mode,
      arguments: arguments_,
      preferences,
      input: options.input ?? null,
      launchContext: options.launchContext ?? null,
      background,
      environment: environmentParams(plugin, { background, launchType: options.launchType }),
    },
  })
}

export function defaultArgumentValues(definitions: PluginArgument[]): Record<string, string | boolean> {
  const values: Record<string, string | boolean> = {}
  for (const definition of definitions) {
    if (definition.type === 'checkbox') {
      values[definition.name] = typeof definition.default === 'boolean' ? definition.default : false
    } else if (definition.type === 'dropdown') {
      values[definition.name] =
        typeof definition.default === 'string' ? definition.default : (definition.data?.[0]?.value ?? '')
    } else {
      values[definition.name] = typeof definition.default === 'string' ? definition.default : ''
    }
  }
  return values
}

export function usageEntries() {
  return Object.entries(usage())
    .map(([id, entry]) => {
      const record = commandRecords().find((item) => item.record.id === id)
      return { id, title: record?.record.title ?? id, count: entry.count, lastUsedAt: entry.lastUsedAt }
    })
    .sort((a, b) => b.lastUsedAt - a.lastUsedAt)
}

export async function loadAppSettings() {
  const raw = appSettingsFile ? await readFile(appSettingsFile, 'utf8').catch(() => null) : null
  appSettings.set(parseAppSettings(typeof raw === 'string' ? raw : null))
}

export function setAppSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
  const next = { ...appSettings(), [key]: value }
  appSettings.set(next)
  if (appSettingsFile) void writeFile(appSettingsFile, serializeAppSettings(next)).catch(() => {})
}

export function previewAppSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
  appSettings.set({ ...appSettings(), [key]: value })
}

export function isPluginEnabled(pluginId: string): boolean {
  return !appSettings().disabledPlugins.includes(pluginId)
}

export function setPluginEnabled(pluginId: string, enabled: boolean) {
  const current = appSettings().disabledPlugins
  const next = enabled ? current.filter((id) => id !== pluginId) : current.includes(pluginId) ? current : [...current, pluginId]
  setAppSetting('disabledPlugins', next)
}

export function resetAppSettings() {
  const next = { ...DEFAULT_APP_SETTINGS }
  appSettings.set(next)
  if (appSettingsFile) void writeFile(appSettingsFile, serializeAppSettings(next)).catch(() => {})
}
