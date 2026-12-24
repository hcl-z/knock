import type { JsonValue, MenuBarItem, MenuBarResult, PluginEffect } from './types'

function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function parseArguments(value: unknown): Record<string, string | boolean> | null {
  const record = recordOf(value)
  if (!record) return null
  const out: Record<string, string | boolean> = {}
  for (const [key, item] of Object.entries(record)) {
    if (typeof item !== 'string' && typeof item !== 'boolean') return null
    out[key] = item
  }
  return out
}

export function parsePluginEffect(value: unknown): PluginEffect | null {
  const record = recordOf(value)
  if (!record) return null
  const effect: PluginEffect = {}
  if (record.close === true) effect.close = true
  if (record.closeLauncher === true) effect.closeLauncher = true
  if (record.hideWindow === true) effect.hideWindow = true
  if (record.showWindow === true) effect.showWindow = true
  if (record.restoreFocus === true) effect.restoreFocus = true
  if (record.paste === true) effect.paste = true
  if (record.openSettings === true) effect.openSettings = true
  const toast = recordOf(record.toast)
  if (toast && typeof toast.text === 'string' && toast.text.length > 0) {
    effect.toast = { text: toast.text, tone: toast.tone === 'err' ? 'err' : 'ok' }
  }
  const hud = recordOf(record.hud)
  if (hud && typeof hud.title === 'string' && hud.title.length > 0) {
    effect.hud = {
      title: hud.title,
      ...(typeof hud.message === 'string' && hud.message.length > 0 ? { message: hud.message } : {}),
    }
  }
  const run = recordOf(record.run)
  if (run && typeof run.command === 'string' && run.command.length > 0) {
    const args = 'arguments' in run ? parseArguments(run.arguments) : undefined
    const validArgs = !('arguments' in run) || args !== null
    const validPlugin = !('pluginId' in run) || typeof run.pluginId === 'string'
    const validContext = !('context' in run) || recordOf(run.context) !== null
    if (validArgs && validPlugin && validContext) {
      effect.run = {
        command: run.command,
        ...(typeof run.pluginId === 'string' && run.pluginId ? { pluginId: run.pluginId } : {}),
        ...(args ? { arguments: args } : {}),
        ...(recordOf(run.context) ? { context: run.context as Record<string, JsonValue> } : {}),
        ...(run.background === true ? { background: true } : {}),
      }
    }
  }
  const metadata = recordOf(record.metadata)
  if (metadata && 'subtitle' in metadata) {
    if (metadata.subtitle === null) effect.metadata = { subtitle: null }
    else if (typeof metadata.subtitle === 'string') effect.metadata = { subtitle: metadata.subtitle }
  }
  const notify = recordOf(record.notify)
  if (notify && typeof notify.title === 'string' && notify.title.length > 0) {
    effect.notify = {
      title: notify.title,
      ...(typeof notify.body === 'string' ? { body: notify.body } : {}),
      ...(typeof notify.id === 'string' && notify.id.length > 0 ? { id: notify.id } : {}),
    }
  }
  return Object.keys(effect).length > 0 ? effect : null
}

function parseMenuBarItem(value: unknown): MenuBarItem | null {
  const record = recordOf(value)
  if (!record) return null
  if (record.separator === true) return { separator: true }
  if (typeof record.section === 'string' && record.section.trim().length > 0) {
    return { section: record.section.trim() }
  }
  if (typeof record.id !== 'string' || record.id.length === 0) return null
  if (typeof record.title !== 'string' || record.title.length === 0) return null
  const item: MenuBarItem = { id: record.id, title: record.title }
  if (typeof record.subtitle === 'string') item.subtitle = record.subtitle
  if (typeof record.tooltip === 'string') item.tooltip = record.tooltip
  if (typeof record.icon === 'string') item.icon = record.icon
  if (typeof record.checked === 'boolean') item.checked = record.checked
  if (typeof record.disabled === 'boolean') item.disabled = record.disabled
  if (typeof record.shortcut === 'string') item.shortcut = record.shortcut
  if (Array.isArray(record.items)) {
    const items = record.items.map(parseMenuBarItem).filter((entry): entry is MenuBarItem => entry !== null)
    if (items.length > 0) item.items = items
  }
  return item
}

export function parseMenuBarResult(value: unknown): MenuBarResult | null {
  const record = recordOf(value)
  if (!record) return null
  const result: MenuBarResult = {}
  if (typeof record.title === 'string') result.title = record.title
  if (typeof record.icon === 'string' && record.icon) result.icon = record.icon
  if (typeof record.tooltip === 'string') result.tooltip = record.tooltip
  if (Array.isArray(record.menu)) {
    const menu = record.menu.map(parseMenuBarItem).filter((item): item is MenuBarItem => item !== null)
    if (menu.length > 0) result.menu = menu
  }
  return Object.keys(result).length > 0 ? result : null
}
