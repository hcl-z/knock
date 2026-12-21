import { isSecurePreference, scopedValues, withScopedValue, type PreferenceValue } from '../plugins/preferences'
import { openSettingsWindow, type SettingsField, type SettingsGroup, type SettingsModel, type SettingsSection } from '../settings-window'
import type { AppSettings } from '../app-settings'
import type { LoadedPlugin } from '../plugins/loader'
import type { PluginPreference } from '../plugins/types'
import {
  appSettings,
  apps,
  argumentForm,
  dataRoot,
  plugins,
  preferenceStores,
  settingsPage,
  showLauncher,
  showToast,
  view,
} from './state'
import { savePreferenceStores, setAppSetting, usageEntries } from './data'
import { loadPlugins } from './background'
import { installFromFolder, installFromZip } from './install'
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

export function appSettingsModel(): SettingsModel {
  const sections: SettingsSection[] = [
    { key: 'general', title: '通用', subtitle: '启动器行为', icon: 'settings' },
    { key: 'plugins', title: '插件', subtitle: `${plugins().length} 个已加载`, icon: 'puzzle' },
    { key: 'usage', title: '使用记录', subtitle: '最近使用的命令', icon: 'chart-column' },
    { key: 'about', title: '关于', subtitle: '版本与数据目录', icon: 'info' },
  ]
  const groups: SettingsGroup[] = [
    {
      key: 'general',
      title: '启动器',
      fields: [
        {
          name: 'dismissOnBlur',
          title: '失焦时关闭',
          kind: 'checkbox',
          description: '搜索窗口失去焦点时自动隐藏',
          value: () => appSettings().dismissOnBlur,
        },
        {
          name: 'showPermissions',
          title: '显示权限摘要',
          kind: 'checkbox',
          description: '在结果列表右侧显示插件申请的权限',
          value: () => appSettings().showPermissions,
        },
        {
          name: 'pinyinSearch',
          title: '拼音搜索',
          kind: 'checkbox',
          description: '用全拼和首字母匹配中文标题',
          value: () => appSettings().pinyinSearch,
        },
      ],
      note: '快捷键 mod+shift+space 修改后需要重启启动器生效',
    },
    {
      key: 'plugins',
      title: '已安装插件',
      fields: pluginPreferenceFields(),
      actions: [
        { label: '插件管理…', onPress: openPluginCenterFromSettings },
        { label: '从 zip 安装…', onPress: () => void installFromZip() },
        { label: '安装插件目录…', onPress: () => void installFromFolder() },
        { label: '重载插件', onPress: () => void loadPlugins() },
      ],
      note: (() => {
        const dev = plugins().filter((plugin) => plugin.dev !== undefined)
        const base = `${plugins().length} 个插件已加载`
        return dev.length > 0 ? `${base}，${dev.length} 个开发中：${dev.map((plugin) => plugin.package.manifest.title).join('、')}` : base
      })(),
    },
    {
      key: 'usage',
      title: '最近使用',
      fields: [],
      note: usageEntries()
        .slice(0, 8)
        .map((entry) => `${entry.title}（${entry.count} 次）`)
        .join('、') || '还没有使用记录',
    },
    {
      key: 'about',
      title: 'Knock',
      fields: [],
      note: `版本 1.0.0 · 数据目录 ${dataRoot ?? '无'}`,
    },
  ]
  return {
    title: '设置',
    sections,
    groups,
    searchPlaceholder: '搜索设置',
    onFieldChange: (groupKey, name, value) => {
      if (groupKey === 'general') {
        if (name === 'dismissOnBlur' || name === 'showPermissions' || name === 'pinyinSearch') {
          setAppSetting(name, value === true)
        }
        return
      }
      if (groupKey === 'plugins') setPluginPreference(name, value)
    },
  }
}

export function pluginPreferenceFields(): SettingsField[] {
  const fields: SettingsField[] = []
  for (const plugin of plugins()) {
    const manifest = plugin.package.manifest
    const definitions = manifest.preferences ?? []
    if (definitions.length === 0) continue
    const id = manifest.id
    for (const definition of definitions) {
      const useApps = definition.type === 'appPicker'
      fields.push({
        name: `${id}:${definition.name}`,
        title: `${manifest.title} · ${definition.title}`,
        kind: useApps ? 'dropdown' : definition.type,
        description: definition.description,
        placeholder: definition.placeholder,
        options: useApps ? apps().map((app) => ({ title: app.name, value: app.path })) : definition.data,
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
      })
    }
  }
  return fields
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

function openPluginCenterFromSettings() {
  showLauncher()
  view.set('plugins')
}

export function openGeneralSettings() {
  openSettingsWindow(appSettingsModel())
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
  argumentForm.set(null)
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
