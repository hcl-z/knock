export type PluginMode = 'view' | 'no-view' | 'menu-bar' | 'widget' | 'service'

export type PluginPlatform = 'macos' | 'windows' | 'linux'

export type TextTriggerMatch = {
  pattern?: string
  minLength?: number
  maxLength?: number
}

export type PluginTrigger =
  | { type: 'text'; match?: TextTriggerMatch; label?: string }
  | {
      type: 'files'
      fileType?: 'file' | 'directory'
      extensions?: string[]
      exclude?: string[]
      match?: string
      minLength?: number
      maxLength?: number
      label?: string
    }
  | { type: 'image'; label?: string }
  | { type: 'window'; match: { applications: string[]; title?: string }; label?: string }

export function triggerList(trigger: PluginTrigger | PluginTrigger[] | null | undefined): PluginTrigger[] {
  if (!trigger) return []
  return Array.isArray(trigger) ? trigger : [trigger]
}

export type PluginArgument = {
  name: string
  title: string
  type: 'text' | 'password' | 'dropdown' | 'checkbox' | 'file' | 'directory' | 'appPicker'
  required?: boolean
  placeholder?: string
  default?: string | boolean
  data?: { title: string; value: string }[]
}

export type PluginPreference = PluginArgument & {
  description?: string
}

export type PluginHostRpc = 'reveal' | 'openPath' | 'openUrl'

export type PluginCapabilities = {
  clipboard?: boolean
  clipboardWatch?: boolean
  picker?: boolean
  storage?: boolean
  secureStorage?: boolean
  notifications?: boolean
  openUrl?: boolean
  network?: { hosts: string[] }
  fs?: { read?: string[]; write?: string[] }
  host?: PluginHostRpc[]
  windows?: { kinds: ('normal' | 'panel' | 'menu-bar')[] }
  selection?: boolean
  apps?: boolean
  webview?: { hosts?: string[]; input?: boolean }
  process?: { execute: string[]; env?: string[] }
  screen?: { capture?: boolean; colorPick?: boolean; input?: boolean }
  schedule?: boolean
  tools?: boolean
  resources?: boolean
  mcp?: boolean
  skills?: boolean
}

export type PluginSchedule = {
  interval: string
  concurrency?: 'replace' | 'queue' | 'drop'
}

export type PluginCommand = {
  name: string
  title: string
  subtitle?: string
  description?: string
  icon?: string
  mode: PluginMode
  entry: string
  keywords?: string[]
  trigger?: PluginTrigger | PluginTrigger[]
  arguments?: PluginArgument[]
  preferences?: PluginPreference[]
  schedule?: PluginSchedule
  timeout?: string
  disabledByDefault?: boolean
  platforms?: PluginPlatform[]
}

export type PluginTool = {
  description: string
  inputSchema: Record<string, unknown>
  outputSchema?: Record<string, unknown>
}

export type PluginMcpServer = {
  name: string
  transport: 'stdio' | 'http'
  command?: string
  args?: string[]
  url?: string
  env?: Record<string, string>
}

export type PluginSkill = {
  name: string
  title?: string
  entry: string
  version?: string
}

export type PluginWidget = {
  name: string
  title: string
  entry: string
  sizes: ('small' | 'medium' | 'large')[]
  refresh?: string
}

export type PluginManifest = {
  schema: 1
  id: string
  name: string
  title: string
  description: string
  author: string
  version: string
  build: number
  icon: string
  categories: string[]
  keywords?: string[]
  runtime: { nsh: string }
  commands: PluginCommand[]
  widgets?: PluginWidget[]
  tools?: Record<string, PluginTool>
  mcp?: PluginMcpServer[]
  skills?: PluginSkill[]
  resources?: { entry: string }
  preferences?: PluginPreference[]
  capabilities: PluginCapabilities
}

export type PluginManifestIssue = {
  path: string
  code: string
  message: string
  level: 'error' | 'warning'
}

export type PluginSource = 'local' | 'market' | 'dev'

export type PluginRecord = {
  id: string
  name: string
  version: string
  build: number
  icon: string
  manifestPath: string
  source: PluginSource
  enabled: boolean
  installedAt: number
  commands: PluginCommand[]
}

export type ActionShortcut = string

export type Action =
  | { type: 'open-url'; title: string; url: string; shortcut?: ActionShortcut }
  | { type: 'open-path'; title: string; path: string; shortcut?: ActionShortcut }
  | { type: 'reveal'; title: string; path: string; shortcut?: ActionShortcut }
  | { type: 'copy'; title: string; value: string; shortcut?: ActionShortcut }
  | {
      type: 'run'
      title: string
      plugin: string
      command: string
      arguments?: Record<string, string | boolean>
      shortcut?: ActionShortcut
    }
  | {
      type: 'navigate'
      title: string
      page: 'settings' | 'arguments'
      plugin: string
      command?: string
      shortcut?: ActionShortcut
    }
  | { type: 'confirm'; title: string; message: string; action: Action; shortcut?: ActionShortcut }
  | { type: 'refresh'; title: string; shortcut?: ActionShortcut }

export type PluginErrorCode =
  | 'cancelled'
  | 'timeout'
  | 'invalid-arguments'
  | 'capability-denied'
  | 'unsupported'
  | 'not-found'
  | 'conflict'
  | 'invalid-output'
  | 'failed'

export type PluginError = {
  code: PluginErrorCode | (string & {})
  message: string
  pluginId?: string
  commandName?: string
  retryable?: boolean
}

export type PluginEffectToast = {
  text: string
  tone?: 'ok' | 'err'
}

export type PluginEffectHud = {
  title: string
  message?: string
}

export type PluginEffectRun = {
  pluginId?: string
  command: string
  arguments?: Record<string, string | boolean>
  context?: Record<string, JsonValue>
  background?: boolean
}

export type PluginEffectMetadata = {
  subtitle?: string | null
}

export type PluginEffectNotify = {
  title: string
  body?: string
  id?: string
}

export type PluginEffect = {
  close?: boolean
  closeLauncher?: boolean
  hideWindow?: boolean
  showWindow?: boolean
  restoreFocus?: boolean
  paste?: boolean
  toast?: PluginEffectToast
  hud?: PluginEffectHud
  openSettings?: boolean
  run?: PluginEffectRun
  metadata?: PluginEffectMetadata
  notify?: PluginEffectNotify
}

export type PluginResult<T = unknown> =
  | { ok: true; value: T; effect?: PluginEffect }
  | { ok: false; error: PluginError }

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }

export type TriggerFile = {
  path?: string
  name: string
  type?: string
  isDirectory?: boolean
}

export type ImageInput = {
  url?: string
  path?: string
  type?: string
}

export type WindowInput = {
  application: string
  title: string
}

export type PluginInput = string | TriggerFile[] | ImageInput | WindowInput | null

export type MenuBarItem =
  | { separator: true }
  | { section: string }
  | {
      id: string
      title: string
      subtitle?: string
      tooltip?: string
      icon?: string
      checked?: boolean
      disabled?: boolean
      shortcut?: string
      items?: MenuBarItem[]
    }

export type MenuBarResult = {
  title?: string
  icon?: string
  tooltip?: string
  menu?: MenuBarItem[]
}

export type ViewDeclareKind = 'searchBar' | 'filter' | 'actions'

export type ViewSearchBar = {
  placeholder?: string
  text?: string
  loading?: boolean
  throttle?: string
  keys?: boolean
}

export type ViewFilterItem = {
  value: string
  title: string
  icon?: string
  section?: string
}

export type ViewFilter = {
  tooltip: string
  value?: string
  items: ViewFilterItem[]
}

export type ViewActionStyle = 'regular' | 'destructive'

export type ViewAction = {
  title: string
  icon?: string
  style?: ViewActionStyle
  shortcut?: string
  section?: string
  disabled?: boolean
}

export type ViewDeclare = {
  kind: ViewDeclareKind
  rev: number
  value: ViewSearchBar | ViewFilter | ViewAction[] | null
}

export type CommandInvocation = {
  pluginId: string
  commandName: string
  arguments?: Record<string, string | boolean>
  launchContext?: Record<string, JsonValue>
  input?: PluginInput
  background?: boolean
}

export type CommandContext = {
  pluginId: string
  commandName: string
  mode: PluginMode
  arguments: Record<string, string | boolean>
  preferences: Record<string, string | boolean>
  launchContext?: Record<string, unknown>
  input?: PluginInput
  background: boolean
  signal: AbortSignal
}

export type CommandHandler = (context: CommandContext) => Promise<PluginResult | void> | PluginResult | void
