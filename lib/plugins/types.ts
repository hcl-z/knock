export type PluginMode = 'view' | 'no-view' | 'menu-bar' | 'widget' | 'service'

export type PluginTrigger =
  | { type: 'keyword'; value: string; label?: string }
  | { type: 'text'; match?: { pattern?: string; minLength?: number; maxLength?: number }; label?: string }
  | {
      type: 'files'
      fileType?: 'file' | 'directory'
      extensions?: string[]
      match?: string
      label?: string
    }
  | { type: 'image'; label?: string }
  | { type: 'window'; match: { applications: string[]; title?: string }; label?: string }

export type PluginArgument = {
  name: string
  title: string
  type: 'text' | 'password' | 'dropdown' | 'checkbox' | 'file' | 'directory'
  required?: boolean
  placeholder?: string
  default?: string | boolean
  data?: { title: string; value: string }[]
}

export type PluginPreference = PluginArgument & {
  description?: string
}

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
  host?: ('reveal' | 'openPath' | 'openUrl')[]
  windows?: { kinds: ('normal' | 'panel' | 'menu-bar')[] }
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
  triggers?: PluginTrigger[]
  arguments?: PluginArgument[]
  preferences?: PluginPreference[]
  schedule?: PluginSchedule
  timeout?: string
  disabledByDefault?: boolean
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

export type PluginRecord = {
  id: string
  name: string
  version: string
  build: number
  icon: string
  manifestPath: string
  source: 'builtin' | 'local' | 'market'
  builtin: boolean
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

export type PluginEffect = {
  close?: boolean
  closeLauncher?: boolean
  restoreFocus?: boolean
  paste?: boolean
  toast?: PluginEffectToast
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

export type TriggerPayload =
  | { type: 'text'; text: string }
  | { type: 'files'; files: TriggerFile[] }
  | { type: 'image'; image: { url?: string; path?: string; type?: string } }

export type CommandInvocation = {
  pluginId: string
  commandName: string
  arguments?: Record<string, string | boolean>
  context?: Record<string, JsonValue>
  trigger?: TriggerPayload
  background?: boolean
}

export type CommandContext = {
  pluginId: string
  commandName: string
  mode: PluginMode
  arguments: Record<string, string | boolean>
  preferences: Record<string, string | boolean>
  context?: Record<string, unknown>
  trigger?: TriggerPayload
  background: boolean
  signal: AbortSignal
}

export type TriggerContext = {
  trigger: PluginTrigger['type']
  text?: string
  files?: { path: string; name: string; type?: string }[]
  image?: { path: string; type: string }
  window?: { application: string; title: string }
  signal: AbortSignal
}

export type CommandHandler = (context: CommandContext) => Promise<PluginResult | void> | PluginResult | void
