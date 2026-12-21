export type AppSettings = {
  dismissOnBlur: boolean
  showPermissions: boolean
  pinyinSearch: boolean
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  dismissOnBlur: true,
  showPermissions: true,
  pinyinSearch: true,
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
  return {
    dismissOnBlur: typeof record.dismissOnBlur === 'boolean' ? record.dismissOnBlur : DEFAULT_APP_SETTINGS.dismissOnBlur,
    showPermissions: typeof record.showPermissions === 'boolean' ? record.showPermissions : DEFAULT_APP_SETTINGS.showPermissions,
    pinyinSearch: typeof record.pinyinSearch === 'boolean' ? record.pinyinSearch : DEFAULT_APP_SETTINGS.pinyinSearch,
  }
}

export function serializeAppSettings(settings: AppSettings): string {
  return `${JSON.stringify(settings, null, 2)}\n`
}
