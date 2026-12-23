import type { CommandRecord } from '../plugins/command-index'
import type { LoadedPlugin } from '../plugins/loader'
import type { PreferenceValue } from '../plugins/preferences'
import type { JsonValue, PluginArgument, PluginInput, PluginPreference, PluginResult, TriggerFile } from '../plugins/types'
import type { IconName } from '../icons'

export type MiniRef = { command(name: string, args?: unknown): void }

export type Row =
  | { kind: 'command'; key: string; record: CommandRecord; plugin: LoadedPlugin; score: number }
  | { kind: 'plugin'; key: string; plugin: LoadedPlugin; score: number }
  | {
      kind: 'trigger'
      key: string
      record: CommandRecord
      plugin: LoadedPlugin
      label: string
      detail?: string
      score: number
      input?: PluginInput
      resolve?: () => Promise<PluginInput | null>
    }
  | { kind: 'app'; key: string; name: string; path: string; icon: string | null; launch?: string[][]; score: number }
  | { kind: 'clipboard'; key: string; files: TriggerFile[]; score: number }
  | { kind: 'file'; key: string; name: string; path: string; dir: string; isDir: boolean; mtime: number; score: number }

export type Section = { title: string; rows: Row[] }

export type ListItem = {
  key: string
  header: string | null
  title: string
  subtitle: string | null
  source: string
  dev: boolean
  glyph: string
  iconName: IconName | null
  iconImage: string | null
  index: number
  row: Row | null
}

export type DropEvent = {
  uris?: string[]
  mimeTypes?: string[]
  files?: { name: string; type?: string }[]
}

export type BackgroundRun = {
  key: string
  plugin: LoadedPlugin
  pluginId: string
  commandName: string
  config: string
  onDone: (result: PluginResult) => void
}

export type WidgetRecord = {
  id: string
  pluginId: string
  pluginName: string
  name: string
  title: string
  sizes: ('small' | 'medium' | 'large')[]
  refreshMs: number
  source: string
}

export type RunningCommand = {
  record: CommandRecord
  plugin: LoadedPlugin
  source: string
  arguments: Record<string, string | boolean>
  input?: PluginInput
  launchContext?: Record<string, JsonValue>
  nonce: number
  config: string
  timeoutMs: number
  noView: boolean
}

export type ArgumentForm = {
  record: CommandRecord
  plugin: LoadedPlugin
  source: string
  values: Record<string, string | boolean>
  error: string | null
}

export type SettingsScope = {
  key: string
  title: string
  commandName: string | null
  definitions: PluginPreference[]
}

export type SettingsPage = {
  plugin: LoadedPlugin
  scopes: SettingsScope[]
  draft: Record<string, Record<string, PreferenceValue>>
  error: string | null
}

export type FieldDefinition = PluginArgument & { description?: string }

export type PanelEntry = {
  title: string
  shortcut?: string
  keys?: string[]
  icon?: IconName
  danger?: boolean
  run: () => void
}

export type DockItem = {
  key: string
  title: string
  icon: IconName
  run: () => void
}

export type PanelSection = {
  title: string | null
  entries: PanelEntry[]
}

export type Confirmation = {
  title: string
  message: string
  confirmLabel: string
  onConfirm: () => void
}
