import type {
  PluginCommand,
  PluginManifest,
  PluginManifestIssue,
  PluginPreference,
  PluginTrigger,
} from './types'

const ID = /^[a-z0-9]+(?:[.-][a-z0-9]+)+$/
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
const HOST = /^(?:\*\.)?[a-z0-9](?:[a-z0-9.*-]*[a-z0-9])?(?::\d+)?$/i
const COMMAND_NAME = /^[a-z0-9][a-z0-9-]*$/
const ROOTS = new Set(['${dataDir}', '${pluginDir}', '${homeDir}', '${cacheDir}'])
const MODES = new Set(['view', 'no-view', 'menu-bar', 'widget', 'service'])
const TRIGGERS = new Set(['text', 'files', 'image', 'window'])
const ARGUMENT_TYPES = new Set(['text', 'password', 'dropdown', 'checkbox', 'file', 'directory', 'appPicker'])
const PLATFORMS = new Set(['macos', 'windows', 'linux'])
const HOST_RPCS = ['reveal', 'openPath', 'openUrl']
const CONCURRENCY = new Set(['replace', 'queue', 'drop'])
const CAPABILITIES = new Set([
  'clipboard',
  'clipboardWatch',
  'picker',
  'storage',
  'secureStorage',
  'notifications',
  'openUrl',
  'network',
  'fs',
  'host',
  'windows',
  'selection',
  'apps',
  'webview',
  'process',
  'screen',
  'schedule',
  'tools',
  'resources',
  'mcp',
  'skills',
])

function issue(
  issues: PluginManifestIssue[],
  path: string,
  code: string,
  message: string,
  level: 'error' | 'warning' = 'error',
) {
  issues.push({ path, code, message, level })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function stringField(
  value: unknown,
  path: string,
  issues: PluginManifestIssue[],
  options: { required?: boolean; max?: number } = {},
): value is string {
  if (typeof value !== 'string' || !value.trim()) {
    if (options.required !== false) issue(issues, path, 'string.required', '必须是非空字符串')
    return false
  }
  if (options.max !== undefined && value.length > options.max)
    issue(issues, path, 'string.too_long', `长度不能超过 ${options.max}`)
  return true
}

function validateCapabilities(value: unknown, issues: PluginManifestIssue[]) {
  if (!isRecord(value)) {
    issue(issues, 'capabilities', 'capabilities.required', '必须是对象')
    return
  }
  for (const key of Object.keys(value)) {
    if (!CAPABILITIES.has(key)) issue(issues, `capabilities.${key}`, 'capability.unknown', '不是受支持的 capability')
  }
  for (const key of [
    'clipboard',
    'clipboardWatch',
    'picker',
    'storage',
    'secureStorage',
    'notifications',
    'openUrl',
    'selection',
    'apps',
    'schedule',
    'tools',
    'resources',
    'mcp',
    'skills',
  ]) {
    if (key in value && typeof value[key] !== 'boolean')
      issue(issues, `capabilities.${key}`, 'capability.type', '必须是布尔值')
  }
  if ('network' in value) {
    const network = value.network
    if (!isRecord(network) || !Array.isArray(network.hosts))
      issue(issues, 'capabilities.network.hosts', 'network.hosts', '必须是 host 数组')
    else
      network.hosts.forEach((host, i) => {
        if (typeof host !== 'string' || !HOST.test(host) || host.includes('://'))
          issue(issues, `capabilities.network.hosts[${i}]`, 'network.host', '不是合法 host')
      })
  }
  if ('fs' in value) {
    const fs = value.fs
    if (!isRecord(fs)) issue(issues, 'capabilities.fs', 'fs.type', '必须是对象')
    else
      for (const key of ['read', 'write']) {
        if (!(key in fs)) continue
        if (!Array.isArray(fs[key])) issue(issues, `capabilities.fs.${key}`, 'fs.roots', '必须是目录根数组')
        else
          (fs[key] as unknown[]).forEach((root, i) => {
            if (typeof root !== 'string' || !ROOTS.has(root))
              issue(issues, `capabilities.fs.${key}[${i}]`, 'fs.root', '只允许 ${dataDir}、${pluginDir}、${homeDir} 或 ${cacheDir}')
          })
      }
  }
  if ('host' in value) {
    if (!Array.isArray(value.host)) issue(issues, 'capabilities.host', 'host.type', '必须是 RPC 名称数组')
    else
      (value.host as unknown[]).forEach((name, i) => {
        if (!HOST_RPCS.includes(String(name)))
          issue(issues, `capabilities.host[${i}]`, 'host.unknown', '不是受支持的 Host RPC')
      })
  }
  if ('webview' in value) {
    const webview = value.webview
    if (!isRecord(webview)) issue(issues, 'capabilities.webview', 'webview.type', '必须是对象')
    else {
      if ('hosts' in webview) {
        if (!Array.isArray(webview.hosts)) issue(issues, 'capabilities.webview.hosts', 'webview.hosts', '必须是 host 数组')
        else
          (webview.hosts as unknown[]).forEach((host, i) => {
            if (typeof host !== 'string' || !HOST.test(host) || host.includes('://'))
              issue(issues, `capabilities.webview.hosts[${i}]`, 'webview.host', '不是合法 host')
          })
      }
      if ('input' in webview && typeof webview.input !== 'boolean')
        issue(issues, 'capabilities.webview.input', 'webview.input', '必须是布尔值')
    }
  }
  if ('process' in value) {
    const processCap = value.process
    if (!isRecord(processCap) || !Array.isArray(processCap.execute) || processCap.execute.length === 0) {
      issue(issues, 'capabilities.process.execute', 'process.execute', '必须是非空的可执行文件数组')
    } else {
      ;(processCap.execute as unknown[]).forEach((name, i) => {
        if (typeof name !== 'string' || !name.trim() || /[\s/\\]/.test(name))
          issue(issues, `capabilities.process.execute[${i}]`, 'process.execute', '只能写可执行文件名，不能包含空白或路径分隔符')
      })
      if ('env' in processCap) {
        if (!Array.isArray(processCap.env)) issue(issues, 'capabilities.process.env', 'process.env', '必须是环境变量名数组')
        else
          (processCap.env as unknown[]).forEach((name, i) => {
            if (typeof name !== 'string' || !name.trim() || /[=\0]/.test(name))
              issue(issues, `capabilities.process.env[${i}]`, 'process.env', '环境变量名不能为空')
          })
      }
    }
  }
  if ('screen' in value) {
    const screen = value.screen
    if (!isRecord(screen)) issue(issues, 'capabilities.screen', 'screen.type', '必须是对象')
    else {
      for (const key of Object.keys(screen)) {
        if (!['capture', 'colorPick', 'input'].includes(key))
          issue(issues, `capabilities.screen.${key}`, 'screen.option', '不是受支持的屏幕选项')
        else if (typeof screen[key] !== 'boolean')
          issue(issues, `capabilities.screen.${key}`, 'screen.type', '必须是布尔值')
      }
    }
  }
  if ('windows' in value) {
    const windows = value.windows
    if (!isRecord(windows) || !Array.isArray(windows.kinds))
      issue(issues, 'capabilities.windows.kinds', 'windows.kinds', '必须是窗口类型数组')
    else
      windows.kinds.forEach((kind, i) => {
        if (!['normal', 'panel', 'menu-bar'].includes(String(kind)))
          issue(issues, `capabilities.windows.kinds[${i}]`, 'windows.kind', '不是受支持的窗口类型')
      })
  }
}

function validateTriggers(value: unknown, path: string, issues: PluginManifestIssue[]) {
  if (Array.isArray(value)) {
    if (value.length === 0) {
      issue(issues, path, 'trigger.empty', 'trigger 数组不能为空')
      return
    }
    value.forEach((trigger, index) => validateTrigger(trigger, `${path}[${index}]`, issues))
    return
  }
  validateTrigger(value, path, issues)
}

function validateTrigger(value: unknown, path: string, issues: PluginManifestIssue[]) {
  if (!isRecord(value) || typeof value.type !== 'string' || !TRIGGERS.has(value.type)) {
    issue(issues, path, 'trigger.type', '不是受支持的触发器')
    return
  }
  if ('label' in value && typeof value.label !== 'string') issue(issues, `${path}.label`, 'trigger.label', 'label 必须是字符串')
  const trigger = value as PluginTrigger
  if (trigger.type === 'window') {
    if (
      !isRecord(trigger.match) ||
      !Array.isArray(trigger.match.applications) ||
      trigger.match.applications.length === 0 ||
      trigger.match.applications.some((item) => typeof item !== 'string' || !item.trim())
    ) {
      issue(issues, `${path}.match`, 'trigger.window', '窗口触发器必须声明 applications')
    } else if (trigger.match.title !== undefined) {
      if (typeof trigger.match.title !== 'string') issue(issues, `${path}.match.title`, 'trigger.window', 'title 必须是字符串')
      else {
        try {
          new RegExp(trigger.match.title)
        } catch {
          issue(issues, `${path}.match.title`, 'trigger.window', 'title 不是合法正则')
        }
      }
    }
  }
  if (trigger.type === 'text' && trigger.match) {
    if (!isRecord(trigger.match)) issue(issues, `${path}.match`, 'trigger.text', 'match 必须是对象')
    else {
      if ('pattern' in trigger.match && typeof trigger.match.pattern !== 'string')
        issue(issues, `${path}.match.pattern`, 'trigger.text', 'pattern 必须是字符串')
      if ('pattern' in trigger.match && typeof trigger.match.pattern === 'string') {
        try {
          new RegExp(trigger.match.pattern)
        } catch {
          issue(issues, `${path}.match.pattern`, 'trigger.text', 'pattern 不是合法正则')
        }
      }
      for (const key of ['minLength', 'maxLength'] as const) {
        if (key in trigger.match && (!Number.isInteger(trigger.match[key]) || Number(trigger.match[key]) < 0))
          issue(issues, `${path}.match.${key}`, 'trigger.text', `${key} 必须是非负整数`)
      }
    }
  }
  if (trigger.type === 'files') {
    if (trigger.fileType !== undefined && trigger.fileType !== 'file' && trigger.fileType !== 'directory')
      issue(issues, `${path}.fileType`, 'trigger.files', 'fileType 只能是 file 或 directory')
    for (const key of ['extensions', 'exclude'] as const) {
      if (trigger[key] === undefined) continue
      if (!Array.isArray(trigger[key])) issue(issues, `${path}.${key}`, 'trigger.files', `${key} 必须是数组`)
      else
        trigger[key]!.forEach((extension, i) => {
          if (typeof extension !== 'string' || !extension.trim() || /[\\/\s]/.test(extension))
            issue(issues, `${path}.${key}[${i}]`, `trigger.${key}`, '扩展名不能为空，且不能包含空白或路径分隔符')
        })
    }
    if (trigger.match !== undefined) {
      if (typeof trigger.match !== 'string') issue(issues, `${path}.match`, 'trigger.files', 'match 必须是字符串')
      else {
        try {
          new RegExp(trigger.match)
        } catch {
          issue(issues, `${path}.match`, 'trigger.files', 'match 不是合法正则')
        }
      }
    }
    for (const key of ['minLength', 'maxLength'] as const) {
      if (key in trigger && (!Number.isInteger(trigger[key]) || Number(trigger[key]) < 0))
        issue(issues, `${path}.${key}`, 'trigger.files', `${key} 必须是非负整数`)
    }
    if (trigger.minLength !== undefined && trigger.maxLength !== undefined && trigger.minLength > trigger.maxLength)
      issue(issues, `${path}.minLength`, 'trigger.files', 'minLength 不能大于 maxLength')
  }
}

function validateArgumentShape(
  item: unknown,
  path: string,
  issues: PluginManifestIssue[],
  codePrefix: 'argument' | 'preference',
) {
  if (!isRecord(item)) {
    issue(issues, path, `${codePrefix}.object`, '必须是对象')
    return null
  }
  const value = item as PluginPreference
  const validName = stringField(value.name, `${path}.name`, issues)
  stringField(value.title, `${path}.title`, issues)
  if (!ARGUMENT_TYPES.has(String(value.type))) issue(issues, `${path}.type`, `${codePrefix}.type`, '不是受支持的类型')
  if (value.type === 'dropdown' && (!Array.isArray(value.data) || value.data.length === 0))
    issue(issues, `${path}.data`, `${codePrefix}.options`, '下拉项必须提供选项')
  if (value.type !== 'dropdown' && value.data !== undefined && !Array.isArray(value.data))
    issue(issues, `${path}.data`, `${codePrefix}.options`, '选项必须是数组')
  if ('required' in value && typeof value.required !== 'boolean')
    issue(issues, `${path}.required`, `${codePrefix}.type`, 'required 必须是布尔值')
  return validName ? value.name : null
}

function validatePreferences(value: unknown, path: string, issues: PluginManifestIssue[]) {
  if (value === undefined) return
  if (!Array.isArray(value)) {
    issue(issues, path, 'preferences.type', '必须是数组')
    return
  }
  const names = new Set<string>()
  value.forEach((item, i) => {
    const itemPath = `${path}[${i}]`
    const name = validateArgumentShape(item, itemPath, issues, 'preference')
    if (name && names.has(name)) issue(issues, `${itemPath}.name`, 'preference.duplicate', '偏好名称不能重复')
    if (name) names.add(name)
  })
}

function validateArguments(value: unknown, path: string, issues: PluginManifestIssue[]) {
  if (value === undefined) return
  if (!Array.isArray(value)) {
    issue(issues, path, 'arguments.type', '必须是数组')
    return
  }
  const names = new Set<string>()
  value.forEach((item, i) => {
    const itemPath = `${path}[${i}]`
    const name = validateArgumentShape(item, itemPath, issues, 'argument')
    if (name && names.has(name)) issue(issues, `${itemPath}.name`, 'argument.duplicate', '参数名称不能重复')
    if (name) names.add(name)
  })
}

function validateSchedule(value: unknown, path: string, issues: PluginManifestIssue[]) {
  if (value === undefined) return
  if (!isRecord(value)) {
    issue(issues, path, 'schedule.type', '必须是对象')
    return
  }
  if (!stringField(value.interval, `${path}.interval`, issues)) return
  if (!/^\d+[smhd]$/.test(value.interval)) issue(issues, `${path}.interval`, 'schedule.interval', '间隔格式必须是 15m 这类写法')
  if (value.concurrency !== undefined && !CONCURRENCY.has(String(value.concurrency)))
    issue(issues, `${path}.concurrency`, 'schedule.concurrency', '不是受支持的并发策略')
}

const SCHEMA_TYPES = new Set(['object', 'array', 'string', 'number', 'integer', 'boolean', 'null'])

function validateToolSchema(value: unknown, path: string, issues: PluginManifestIssue[], topLevelObject = true) {
  if (!isRecord(value)) {
    issue(issues, path, 'tool.schema', '必须是 JSON Schema 对象')
    return
  }
  if ('type' in value) {
    if (typeof value.type !== 'string' || !SCHEMA_TYPES.has(value.type)) {
      issue(issues, `${path}.type`, 'tool.schema', 'type 必须是 JSON Schema 类型')
    } else if (topLevelObject && value.type !== 'object') {
      issue(issues, `${path}.type`, 'tool.schema', '顶层 type 必须是 object')
    }
  }
  if ('properties' in value && !isRecord(value.properties))
    issue(issues, `${path}.properties`, 'tool.schema', 'properties 必须是对象')
  if ('required' in value && (!Array.isArray(value.required) || value.required.some((item) => typeof item !== 'string')))
    issue(issues, `${path}.required`, 'tool.schema', 'required 必须是字符串数组')
}

function validateTools(value: unknown, issues: PluginManifestIssue[]) {
  if (value === undefined) return
  if (!isRecord(value)) {
    issue(issues, 'tools', 'tools.type', '必须是对象')
    return
  }
  for (const [name, tool] of Object.entries(value)) {
    const path = `tools.${name}`
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(name)) issue(issues, path, 'tool.name', '工具名必须是小写字母、数字、下划线或短横线')
    if (!isRecord(tool)) {
      issue(issues, path, 'tool.object', '必须是对象')
      continue
    }
    stringField(tool.description, `${path}.description`, issues)
    validateToolSchema(tool.inputSchema, `${path}.inputSchema`, issues)
    if ('outputSchema' in tool && tool.outputSchema !== undefined)
      validateToolSchema(tool.outputSchema, `${path}.outputSchema`, issues, false)
  }
}

function validateWidgets(value: unknown, issues: PluginManifestIssue[]) {
  if (value === undefined) return
  if (!Array.isArray(value)) {
    issue(issues, 'widgets', 'widgets.type', '必须是数组')
    return
  }
  const names = new Set<string>()
  const entries = new Set<string>()
  value.forEach((item, i) => {
    const path = `widgets[${i}]`
    if (!isRecord(item)) {
      issue(issues, path, 'widget.object', '必须是对象')
      return
    }
    if (!stringField(item.name, `${path}.name`, issues) || !COMMAND_NAME.test(String(item.name)))
      issue(issues, `${path}.name`, 'widget.name', '小组件名必须是小写字母、数字和短横线')
    else {
      if (names.has(String(item.name))) issue(issues, `${path}.name`, 'widget.duplicate', '小组件名不能重复')
      names.add(String(item.name))
    }
    stringField(item.title, `${path}.title`, issues)
    if (stringField(item.entry, `${path}.entry`, issues)) {
      if (!safeEntry(item.entry)) issue(issues, `${path}.entry`, 'entry.unsafe', '入口路径不能是绝对路径或包含 ..')
      if (entries.has(item.entry)) issue(issues, `${path}.entry`, 'entry.duplicate', '入口路径不能重复')
      entries.add(item.entry)
    }
    if (
      !Array.isArray(item.sizes) ||
      item.sizes.length === 0 ||
      item.sizes.some((size) => !['small', 'medium', 'large'].includes(String(size)))
    )
      issue(issues, `${path}.sizes`, 'widget.sizes', 'sizes 只能包含 small、medium、large')
    if (item.refresh !== undefined && !/^\d+[smhd]$/.test(String(item.refresh)))
      issue(issues, `${path}.refresh`, 'widget.refresh', '刷新间隔格式必须是 10m 这类写法')
  })
}

function validateMcp(value: unknown, issues: PluginManifestIssue[]) {
  if (value === undefined) return
  if (!Array.isArray(value)) {
    issue(issues, 'mcp', 'mcp.type', '必须是数组')
    return
  }
  const names = new Set<string>()
  value.forEach((item, i) => {
    const path = `mcp[${i}]`
    if (!isRecord(item)) {
      issue(issues, path, 'mcp.object', '必须是对象')
      return
    }
    if (!stringField(item.name, `${path}.name`, issues) || !COMMAND_NAME.test(String(item.name)))
      issue(issues, `${path}.name`, 'mcp.name', '服务器名必须是小写字母、数字和短横线')
    else {
      if (names.has(String(item.name))) issue(issues, `${path}.name`, 'mcp.duplicate', '服务器名不能重复')
      names.add(String(item.name))
    }
    if (item.transport !== 'stdio' && item.transport !== 'http')
      issue(issues, `${path}.transport`, 'mcp.transport', 'transport 只能是 stdio 或 http')
    if (item.transport === 'stdio') {
      if (typeof item.command !== 'string' || !item.command.trim() || /[\s;|&$\`<>()]/.test(item.command))
        issue(issues, `${path}.command`, 'mcp.command', 'stdio 服务器需要不含 shell 元字符的 command')
      if (item.args !== undefined && (!Array.isArray(item.args) || item.args.some((arg) => typeof arg !== 'string' || arg.includes('\0'))))
        issue(issues, `${path}.args`, 'mcp.args', 'args 必须是字符串数组')
      if (item.url !== undefined) issue(issues, `${path}.url`, 'mcp.url', 'stdio 服务器不能声明 url')
    }
    if (item.transport === 'http') {
      if (typeof item.url !== 'string' || !/^https?:\/\/[^\s/]+/.test(item.url))
        issue(issues, `${path}.url`, 'mcp.url', 'http 服务器需要合法的 http(s) url')
      if (item.command !== undefined || item.args !== undefined)
        issue(issues, `${path}.command`, 'mcp.command', 'http 服务器不能声明 command')
    }
    if (item.env !== undefined) {
      if (!isRecord(item.env) || Object.values(item.env).some((entry) => typeof entry !== 'string'))
        issue(issues, `${path}.env`, 'mcp.env', 'env 必须是字符串映射')
    }
  })
}

function validateSkills(value: unknown, issues: PluginManifestIssue[]) {
  if (value === undefined) return
  if (!Array.isArray(value)) {
    issue(issues, 'skills', 'skills.type', '必须是数组')
    return
  }
  const names = new Set<string>()
  value.forEach((item, i) => {
    const path = `skills[${i}]`
    if (!isRecord(item)) {
      issue(issues, path, 'skill.object', '必须是对象')
      return
    }
    if (!stringField(item.name, `${path}.name`, issues) || !COMMAND_NAME.test(String(item.name)))
      issue(issues, `${path}.name`, 'skill.name', 'Skill 名必须是小写字母、数字和短横线')
    else {
      if (names.has(String(item.name))) issue(issues, `${path}.name`, 'skill.duplicate', 'Skill 名不能重复')
      names.add(String(item.name))
    }
    if (item.title !== undefined) stringField(item.title, `${path}.title`, issues, { required: false })
    if (stringField(item.entry, `${path}.entry`, issues) && !safeEntry(item.entry))
      issue(issues, `${path}.entry`, 'skill.entry', '入口路径不能是绝对路径或包含 ..')
    if (item.version !== undefined && (typeof item.version !== 'string' || !VERSION.test(item.version)))
      issue(issues, `${path}.version`, 'skill.version', 'version 必须是 SemVer')
  })
}

function validateRuntime(value: unknown, issues: PluginManifestIssue[]) {
  if (!isRecord(value) || !stringField(value.nsh, 'runtime.nsh', issues)) {
    if (!isRecord(value)) issue(issues, 'runtime', 'runtime.required', '必须声明 nsh 版本范围')
    return
  }
  if (!/^[<>=^~0-9A-Za-z.\s*|-]+$/.test(value.nsh))
    issue(issues, 'runtime.nsh', 'runtime.nsh', '版本范围包含不支持的字符')
}

function safeEntry(value: string): boolean {
  if (!value || value.startsWith('/') || value.includes('\\') || value.includes('\0')) return false
  return value.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..')
}

export function validatePluginManifest(value: unknown): { manifest: PluginManifest | null; issues: PluginManifestIssue[] } {
  const issues: PluginManifestIssue[] = []
  if (!isRecord(value))
    return {
      manifest: null,
      issues: [{ path: '', code: 'manifest.object', message: 'manifest 必须是对象', level: 'error' }],
    }
  if (value.schema !== 1) issue(issues, 'schema', 'schema.unsupported', '只支持 schema 1')
  if (!stringField(value.id, 'id', issues) || !ID.test(String(value.id)))
    issue(issues, 'id', 'id.invalid', '必须是反向域名格式，例如 com.example.plugin')
  if (!stringField(value.name, 'name', issues, { max: 80 })) issue(issues, 'name', 'name.invalid', '必须是 1 到 80 个字符')
  if (!stringField(value.title, 'title', issues, { max: 120 }))
    issue(issues, 'title', 'title.invalid', '必须是 1 到 120 个字符')
  if (!stringField(value.description, 'description', issues, { max: 500 }))
    issue(issues, 'description', 'description.invalid', '必须是 1 到 500 个字符')
  if (!stringField(value.author, 'author', issues, { max: 120 }))
    issue(issues, 'author', 'author.invalid', '必须是 1 到 120 个字符')
  if (!stringField(value.version, 'version', issues) || !VERSION.test(String(value.version)))
    issue(issues, 'version', 'version.invalid', '必须是 SemVer 版本')
  if (!Number.isInteger(value.build) || Number(value.build) < 1)
    issue(issues, 'build', 'build.invalid', '必须是正整数')
  if (stringField(value.icon, 'icon', issues) && !safeEntry(value.icon))
    issue(issues, 'icon', 'icon.invalid', '图标路径不能是绝对路径或包含 ..')
  if (!Array.isArray(value.categories) || value.categories.length === 0)
    issue(issues, 'categories', 'categories.required', '至少需要一个分类')
  if (value.keywords !== undefined) {
    if (!Array.isArray(value.keywords) || value.keywords.some((item) => typeof item !== 'string'))
      issue(issues, 'keywords', 'keywords.type', 'keywords 必须是字符串数组')
  }
  validateRuntime(value.runtime, issues)
  if (!Array.isArray(value.commands) || value.commands.length === 0)
    issue(issues, 'commands', 'commands.required', '至少需要一个命令')
  else {
    const commandNames = new Set<string>()
    value.commands.forEach((command, i) => {
      const path = `commands[${i}]`
      if (!isRecord(command)) {
        issue(issues, path, 'command.object', '必须是对象')
        return
      }
      const item = command as PluginCommand
      const nameOk = stringField(item.name, `${path}.name`, issues) && COMMAND_NAME.test(item.name)
      if (!nameOk) issue(issues, `${path}.name`, 'command.name', '命令名必须是小写字母、数字和短横线')
      if (nameOk && commandNames.has(item.name)) issue(issues, `${path}.name`, 'command.duplicate', '命令名不能重复')
      if (nameOk) commandNames.add(item.name)
      stringField(item.title, `${path}.title`, issues)
      if (stringField(item.entry, `${path}.entry`, issues) && !safeEntry(item.entry))
        issue(issues, `${path}.entry`, 'entry.unsafe', '入口路径不能是绝对路径或包含 ..')
      if (!MODES.has(String(item.mode))) issue(issues, `${path}.mode`, 'command.mode', '不是受支持的模式')
      if (item.icon !== undefined && stringField(item.icon, `${path}.icon`, issues) && !safeEntry(item.icon))
        issue(issues, `${path}.icon`, 'icon.invalid', '图标路径不能是绝对路径或包含 ..')
      if (item.keywords !== undefined) {
        if (!Array.isArray(item.keywords) || item.keywords.some((entry) => typeof entry !== 'string'))
          issue(issues, `${path}.keywords`, 'keywords.type', 'keywords 必须是字符串数组')
      }
      if ('triggers' in item)
        issue(issues, `${path}.triggers`, 'trigger.removed', 'triggers 已移除，改用 trigger（对象或数组）')
      if (item.trigger !== undefined) validateTriggers(item.trigger, `${path}.trigger`, issues)
      if (item.platforms !== undefined) {
        if (!Array.isArray(item.platforms) || item.platforms.some((platform) => !PLATFORMS.has(String(platform))))
          issue(issues, `${path}.platforms`, 'platforms.invalid', 'platforms 只能包含 macos、windows、linux')
      }
      validateArguments(item.arguments, `${path}.arguments`, issues)
      validatePreferences(item.preferences, `${path}.preferences`, issues)
      validateSchedule(item.schedule, `${path}.schedule`, issues)
      if (item.timeout !== undefined && !/^\d+(ms|s|m|h)$/.test(String(item.timeout)))
        issue(issues, `${path}.timeout`, 'timeout.format', '超时格式必须是 30s 这类写法')
    })
  }
  validatePreferences(value.preferences, 'preferences', issues)
  validateWidgets(value.widgets, issues)
  validateTools(value.tools, issues)
  validateMcp(value.mcp, issues)
  validateSkills(value.skills, issues)
  if (value.resources !== undefined) {
    if (!isRecord(value.resources) || !stringField(value.resources.entry, 'resources.entry', issues))
      issue(issues, 'resources', 'resources.type', '必须是包含 entry 的对象')
    else if (!safeEntry(value.resources.entry))
      issue(issues, 'resources.entry', 'entry.unsafe', '入口路径不能是绝对路径或包含 ..')
  }
  validateCapabilities(value.capabilities, issues)
  if (isRecord(value.tools) && Object.keys(value.tools).length > 0) {
    const capabilities = isRecord(value.capabilities) ? value.capabilities : null
    if (!capabilities || capabilities.tools !== true)
      issue(issues, 'tools', 'tool.capability', '声明工具需要 tools 能力')
    if (Array.isArray(value.commands)) {
      for (const name of Object.keys(value.tools)) {
        const command = value.commands.find((item) => isRecord(item) && item.name === name)
        if (!isRecord(command) || command.mode !== 'no-view')
          issue(issues, `tools.${name}`, 'tool.command', '工具需要同名的 no-view 命令')
      }
    }
  }
  if (value.mcp !== undefined) {
    const capabilities = isRecord(value.capabilities) ? value.capabilities : null
    const hasMcp = Array.isArray(value.mcp) && value.mcp.length > 0
    if (hasMcp && (!capabilities || capabilities.mcp !== true))
      issue(issues, 'mcp', 'mcp.capability', '声明 MCP 服务器需要 mcp 能力')
  }
  if (value.skills !== undefined) {
    const capabilities = isRecord(value.capabilities) ? value.capabilities : null
    const hasSkills = Array.isArray(value.skills) && value.skills.length > 0
    if (hasSkills && (!capabilities || capabilities.skills !== true))
      issue(issues, 'skills', 'skill.capability', '声明 Skill 需要 skills 能力')
  }
  if (value.resources !== undefined) {
    const capabilities = isRecord(value.capabilities) ? value.capabilities : null
    if (!capabilities || capabilities.resources !== true)
      issue(issues, 'resources', 'resource.capability', '声明资源提供器需要 resources 能力')
  }
  if (Array.isArray(value.commands)) {
    const capabilities = isRecord(value.capabilities) ? value.capabilities : null
    const fs = capabilities && isRecord(capabilities.fs) ? capabilities.fs : null
    const canRead = fs !== null && Array.isArray(fs.read) && fs.read.length > 0
    value.commands.forEach((command, i) => {
      if (!isRecord(command) || command.trigger === undefined) return
      const raw = command.trigger
      const list = Array.isArray(raw) ? raw : [raw]
      list.forEach((trigger, j) => {
        if (!isRecord(trigger)) return
        const path = Array.isArray(raw) ? `commands[${i}].trigger[${j}]` : `commands[${i}].trigger`
        if (trigger.type === 'files' && !canRead)
          issue(issues, path, 'trigger.files', '文件触发器需要声明 fs.read 能力')
        if (trigger.type === 'window' && (!capabilities || capabilities.selection !== true))
          issue(issues, path, 'trigger.window', '窗口触发器需要声明 selection 能力')
      })
    })
  }
  const capabilities = isRecord(value.capabilities) ? value.capabilities : null
  if (capabilities && capabilities.apps !== true) {
    const usesAppPicker = (list: unknown): boolean =>
      Array.isArray(list) && list.some((item) => isRecord(item) && item.type === 'appPicker')
    if (usesAppPicker(value.preferences))
      issue(issues, 'preferences', 'field.apps', 'appPicker 字段需要声明 apps 能力')
    if (Array.isArray(value.commands)) {
      value.commands.forEach((command, i) => {
        if (isRecord(command) && (usesAppPicker(command.preferences) || usesAppPicker(command.arguments)))
          issue(issues, `commands[${i}]`, 'field.apps', 'appPicker 字段需要声明 apps 能力')
      })
    }
  }
  const manifest = issues.some((item) => item.level === 'error') ? null : (value as PluginManifest)
  return { manifest, issues }
}
