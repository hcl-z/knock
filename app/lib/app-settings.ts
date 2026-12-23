export type ThemePreference = 'light' | 'dark' | 'system'
export type WindowPosition = 'center' | 'top' | 'cursor'
export type LayoutDensity = 'comfortable' | 'compact'
export type AppLanguage = 'zh-CN' | 'en'

export type AppSettings = {
  dismissOnBlur: boolean
  pinyinSearch: boolean
  theme: ThemePreference
  launchAtLogin: boolean
  hotkey: string[]
  hideAfterRun: boolean
  windowPos: WindowPosition
  language: AppLanguage
  showSubtitle: boolean
  showSource: boolean
  density: LayoutDensity
  glassEffect: boolean
  materialOpacity: number
  autoUpdate: boolean
  analytics: boolean
  tinypngKey: string
  hotkeys: Record<string, string[]>
  disabledPlugins: string[]
}

export const DEFAULT_HOTKEYS: Record<string, string[]> = {
  'com.example.plugins.clipboard:history': ['⌘', '⇧', 'V'],
  'com.example.plugins.screen:color': ['⌥', '⇧', 'C'],
  'com.example.plugins.screen:shot': ['⌥', '⇧', '4'],
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  dismissOnBlur: true,
  pinyinSearch: true,
  theme: 'system',
  launchAtLogin: true,
  hotkey: ['⌘', '⇧', 'Space'],
  hideAfterRun: true,
  windowPos: 'center',
  language: 'zh-CN',
  showSubtitle: true,
  showSource: true,
  density: 'comfortable',
  glassEffect: true,
  materialOpacity: 35,
  autoUpdate: true,
  analytics: false,
  tinypngKey: '',
  hotkeys: DEFAULT_HOTKEYS,
  disabledPlugins: [],
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return typeof value === 'string' && (options as readonly string[]).includes(value) ? (value as T) : fallback
}

export const MATERIAL_OPACITY_RANGE = { min: 0, max: 100 } as const

function num(value: unknown, fallback: number, range: { min: number; max: number }): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(range.max, Math.max(range.min, Math.round(value)))
}

function keys(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) return fallback
  return [...value]
}

function hotkeys(value: unknown, fallback: Record<string, string[]>): Record<string, string[]> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return { ...fallback }
  const out: Record<string, string[]> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (Array.isArray(entry) && entry.every((item) => typeof item === 'string')) out[key] = [...entry]
  }
  return out
}

function strings(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) return [...fallback]
  return [...value]
}

export function parseAppSettings(raw: string | null): AppSettings {
  if (!raw) return { ...DEFAULT_APP_SETTINGS }
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return { ...DEFAULT_APP_SETTINGS }
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return { ...DEFAULT_APP_SETTINGS }
  const record = value as Record<string, unknown>
  const defaults = DEFAULT_APP_SETTINGS
  return {
    dismissOnBlur: bool(record.dismissOnBlur, defaults.dismissOnBlur),
    pinyinSearch: bool(record.pinyinSearch, defaults.pinyinSearch),
    theme: oneOf(record.theme, ['light', 'dark', 'system'] as const, defaults.theme),
    launchAtLogin: bool(record.launchAtLogin, defaults.launchAtLogin),
    hotkey: keys(record.hotkey, defaults.hotkey),
    hideAfterRun: bool(record.hideAfterRun, defaults.hideAfterRun),
    windowPos: oneOf(record.windowPos, ['center', 'top', 'cursor'] as const, defaults.windowPos),
    language: oneOf(record.language, ['zh-CN', 'en'] as const, defaults.language),
    showSubtitle: bool(record.showSubtitle, defaults.showSubtitle),
    showSource: bool(record.showSource, defaults.showSource),
    density: oneOf(record.density, ['comfortable', 'compact'] as const, defaults.density),
    glassEffect: bool(record.glassEffect, defaults.glassEffect),
    materialOpacity: num(record.materialOpacity, defaults.materialOpacity, MATERIAL_OPACITY_RANGE),
    autoUpdate: bool(record.autoUpdate, defaults.autoUpdate),
    analytics: bool(record.analytics, defaults.analytics),
    tinypngKey: typeof record.tinypngKey === 'string' ? record.tinypngKey : defaults.tinypngKey,
    hotkeys: hotkeys(record.hotkeys, defaults.hotkeys),
    disabledPlugins: strings(record.disabledPlugins, defaults.disabledPlugins),
  }
}

export function serializeAppSettings(settings: AppSettings): string {
  return `${JSON.stringify(settings, null, 2)}\n`
}
