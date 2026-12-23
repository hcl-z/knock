import { keysToShortcut } from '../plugins/actions'

export type HotkeyPlanEntry = { id: string; shortcut: string }

export type HotkeyPlan = {
  launcher: string
  launcherError: string
  entries: HotkeyPlanEntry[]
  errors: Record<string, string>
}

const APP_RESERVED_OWNERS: Record<string, string> = {
  'mod+k': '操作面板',
  'mod+p': '插件市场',
  'mod+,': '设置',
  'mod+u': '检查更新',
}

const APP_RESERVED = Object.keys(APP_RESERVED_OWNERS)

export function isReservedShortcut(shortcut: string): boolean {
  return APP_RESERVED.includes(shortcut)
}

export function planHotkeys(
  launcherKeys: string[],
  commandHotkeys: Record<string, string[]>,
  commandIds: string[],
  fallback = 'mod+shift+space',
  titles: Record<string, string> = {},
): HotkeyPlan {
  const errors: Record<string, string> = {}
  const launcherValue = keysToShortcut(launcherKeys)
  const launcherError = !launcherValue
    ? '快捷键无效'
    : APP_RESERVED_OWNERS[launcherValue]
      ? `已被「${APP_RESERVED_OWNERS[launcherValue]}」使用`
      : ''
  if (launcherError) errors.launcher = launcherError
  const launcher = launcherError || !launcherValue ? fallback : launcherValue
  const used = new Map<string, string>()
  used.set(launcher, '全局快捷键')
  for (const shortcut of APP_RESERVED) used.set(shortcut, APP_RESERVED_OWNERS[shortcut])
  const entries: HotkeyPlanEntry[] = []
  for (const id of commandIds) {
    const keys = commandHotkeys[id]
    if (!keys || keys.length === 0) continue
    const shortcut = keysToShortcut(keys)
    if (!shortcut) {
      errors[id] = '快捷键无效'
      continue
    }
    const owner = used.get(shortcut)
    if (owner) {
      errors[id] = `已被「${owner}」使用`
      continue
    }
    used.set(shortcut, titles[id] ?? id)
    entries.push({ id, shortcut })
  }
  return { launcher, launcherError, entries, errors }
}

export function validateHotkey(
  keys: string[],
  target: 'launcher' | { id: string },
  launcherKeys: string[],
  commandHotkeys: Record<string, string[]>,
  commandIds: string[],
  fallback = 'mod+shift+space',
  titles: Record<string, string> = {},
): string | null {
  const shortcut = keysToShortcut(keys)
  if (!shortcut) return '快捷键无效'
  if (APP_RESERVED_OWNERS[shortcut]) return `已被「${APP_RESERVED_OWNERS[shortcut]}」使用`
  const launcher = planHotkeys(launcherKeys, {}, [], fallback).launcher
  if (target === 'launcher') {
    for (const id of commandIds) {
      const existing = keysToShortcut(commandHotkeys[id] ?? [])
      if (existing === shortcut) return `已被「${titles[id] ?? id}」使用`
    }
    return null
  }
  if (shortcut === launcher) return '已被「全局快捷键」使用'
  for (const id of commandIds) {
    if (id === target.id) continue
    const existing = keysToShortcut(commandHotkeys[id] ?? [])
    if (existing === shortcut) return `已被「${titles[id] ?? id}」使用`
  }
  return null
}
