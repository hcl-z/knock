import type { CommandRecord } from './command-index'
import type { LoadedPlugin } from './loader'
import { validateJsonSchema, type JsonSchema } from './runtime'
import type { PluginError, PluginManifest, PluginResult } from './types'
import { triggerList } from './types'

export type ToolDescriptor = {
  id: string
  pluginId: string
  pluginTitle: string
  name: string
  description: string
  inputSchema: Record<string, unknown>
  outputSchema?: Record<string, unknown>
  command: CommandRecord
  manifest: PluginManifest
  sideEffect: boolean
}

export type ToolRegistry = {
  tools: ToolDescriptor[]
  issues: string[]
}

export function toolHasSideEffect(manifest: PluginManifest): boolean {
  const caps = manifest.capabilities
  return Boolean(caps.fs?.write?.length || caps.host?.length || caps.openUrl || caps.clipboard)
}

export function buildToolRegistry(plugins: LoadedPlugin[]): ToolRegistry {
  const tools: ToolDescriptor[] = []
  const issues: string[] = []
  for (const plugin of plugins) {
    const manifest = plugin.package.manifest
    const declared = manifest.tools ?? {}
    const names = Object.keys(declared)
    if (names.length === 0) continue
    if (manifest.capabilities.tools !== true) {
      issues.push(`${manifest.id}: 缺少 tools 能力`)
      continue
    }
    for (const name of names) {
      const command = manifest.commands.find((item) => item.name === name)
      if (!command || command.mode !== 'no-view') {
        issues.push(`${manifest.id}: 工具 ${name} 没有同名的 no-view 命令`)
        continue
      }
      const tool = declared[name]
      tools.push({
        id: `${manifest.id}:${name}`,
        pluginId: manifest.id,
        pluginTitle: manifest.title,
        name,
        description: tool.description,
        inputSchema: tool.inputSchema,
        outputSchema: tool.outputSchema,
        manifest,
        command: {
          id: `${manifest.id}:${command.name}`,
          pluginId: manifest.id,
          pluginName: manifest.title,
          title: command.title,
          subtitle: command.subtitle,
          description: command.description,
          icon: command.icon ?? manifest.icon,
          mode: command.mode,
          entry: command.entry,
          keywords: command.keywords ?? [],
          triggers: triggerList(command.trigger),
          command,
        },
        sideEffect: toolHasSideEffect(manifest),
      })
    }
  }
  return { tools, issues }
}

const SECRET_PATTERNS: [RegExp, string][] = [
  [/\b(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[REDACTED]'],
  [/\bsk-[A-Za-z0-9_-]{6,}/g, '[REDACTED]'],
  [/((?:password|passwd|secret|token|api[_-]?key|authorization)\s*[:=]\s*)[^\s,;&'"]+/gi, '$1[REDACTED]'],
  [/([?&](?:token|key|secret|password|access_token|api_key)=)[^&\s]+/gi, '$1[REDACTED]'],
]

export function redactSecrets(text: string): string {
  let out = text
  for (const [pattern, replacement] of SECRET_PATTERNS) out = out.replace(pattern, replacement)
  return out
}

const SECRET_KEY = /(token|secret|password|passwd|api[_-]?key|authorization|cookie)/i

export function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[TRUNCATED]'
  if (typeof value === 'string') return redactSecrets(value)
  if (typeof value === 'number' || typeof value === 'boolean' || value === null || value === undefined) return value
  if (Array.isArray(value)) return value.map((item) => redactValue(item, depth + 1))
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SECRET_KEY.test(key) ? '[REDACTED]' : redactValue(item, depth + 1)
    }
    return out
  }
  return String(value)
}

export type ToolLogEntry = {
  toolId: string
  pluginId: string
  ok: boolean
  durationMs: number
  input: unknown
  output?: unknown
  error?: PluginError
}

export function formatToolLog(entry: ToolLogEntry): string {
  const safe: Record<string, unknown> = {
    toolId: entry.toolId,
    pluginId: entry.pluginId,
    ok: entry.ok,
    durationMs: entry.durationMs,
    input: redactValue(entry.input),
  }
  if (entry.output !== undefined) safe.output = redactValue(entry.output)
  if (entry.error) safe.error = { code: entry.error.code, message: redactSecrets(entry.error.message) }
  return JSON.stringify(safe)
}

export type ToolRunContext = {
  signal: AbortSignal
  timeoutMs: number
}

export type ToolRunnerOptions = {
  run(tool: ToolDescriptor, input: unknown, context: ToolRunContext): Promise<PluginResult>
  confirm?: (tool: ToolDescriptor, input: unknown) => Promise<boolean> | boolean
  isAvailable?: (tool: ToolDescriptor) => boolean
  timeoutMs?: number
  retries?: number
  onLog?: (line: string) => void
  now?: () => number
}

export type ToolCallResult =
  | { ok: true; output: unknown; attempts: number }
  | { ok: false; error: PluginError; attempts: number }

function cancelled(): PluginResult {
  return { ok: false, error: { code: 'cancelled', message: '工具调用已取消' } }
}

function retryable(error: PluginError): boolean {
  return error.retryable === true || error.code === 'timeout' || error.code === 'failed'
}

export async function invokeTool(
  tool: ToolDescriptor,
  input: unknown,
  options: ToolRunnerOptions,
  externalSignal?: AbortSignal,
): Promise<ToolCallResult> {
  const now = options.now ?? (() => Date.now())
  const started = now()
  const timeoutMs = options.timeoutMs ?? 30_000
  const maxAttempts = (options.retries ?? 1) + 1
  const log = (result: ToolLogEntry) => options.onLog?.(formatToolLog(result))
  const fail = (error: PluginError, attempts: number): ToolCallResult => {
    const finalError = { ...error, message: redactSecrets(error.message), pluginId: tool.pluginId, commandName: tool.name }
    log({ toolId: tool.id, pluginId: tool.pluginId, ok: false, durationMs: now() - started, input, error: finalError })
    return { ok: false, error: finalError, attempts }
  }

  if (tool.manifest.capabilities.tools !== true) {
    return fail({ code: 'capability-denied', message: '插件没有 tools 能力' }, 0)
  }
  if (options.isAvailable && !options.isAvailable(tool)) {
    return fail({ code: 'capability-denied', message: '工具当前不可用' }, 0)
  }
  const inputError = validateJsonSchema(tool.inputSchema as JsonSchema, input)
  if (inputError) return fail({ code: 'invalid-arguments', message: `工具输入无效：${inputError}` }, 0)
  if (externalSignal?.aborted) return fail({ code: 'cancelled', message: '工具调用已取消' }, 0)
  if (tool.sideEffect) {
    if (!options.confirm) return fail({ code: 'capability-denied', message: '该工具需要用户确认' }, 0)
    let allowed = false
    try {
      allowed = await options.confirm(tool, input)
    } catch {
      allowed = false
    }
    if (!allowed) return fail({ code: 'cancelled', message: '用户取消了工具调用' }, 0)
  }

  let attempts = 0
  let lastError: PluginError = { code: 'failed', message: '工具调用失败' }
  while (attempts < maxAttempts) {
    attempts += 1
    if (externalSignal?.aborted) return fail({ code: 'cancelled', message: '工具调用已取消' }, attempts)
    const controller = new AbortController()
    const forwardAbort = () => controller.abort('cancelled')
    externalSignal?.addEventListener('abort', forwardAbort)
    let timer: ReturnType<typeof setTimeout> | null = null
    const timeout = new Promise<PluginResult>((resolve) => {
      timer = setTimeout(() => {
        controller.abort('timeout')
        resolve({ ok: false, error: { code: 'timeout', message: '工具调用超时' } })
      }, timeoutMs)
    })
    let result: PluginResult
    try {
      const running = Promise.resolve()
        .then(() => options.run(tool, input, { signal: controller.signal, timeoutMs }))
        .catch((error: unknown): PluginResult => ({
          ok: false,
          error: { code: 'failed', message: error instanceof Error ? error.message : String(error) },
        }))
      result = await Promise.race([running, timeout])
    } finally {
      if (timer !== null) clearTimeout(timer)
      externalSignal?.removeEventListener('abort', forwardAbort)
    }
    if (externalSignal?.aborted) return fail({ code: 'cancelled', message: '工具调用已取消' }, attempts)
    if (result.ok) {
      if (tool.outputSchema) {
        const outputError = validateJsonSchema(tool.outputSchema as JsonSchema, result.value)
        if (outputError) return fail({ code: 'invalid-output', message: `工具输出无效：${outputError}` }, attempts)
      }
      log({ toolId: tool.id, pluginId: tool.pluginId, ok: true, durationMs: now() - started, input, output: result.value })
      return { ok: true, output: result.value, attempts }
    }
    lastError = result.error ?? { code: 'failed', message: '工具调用失败' }
    if (!retryable(lastError)) return fail(lastError, attempts)
  }
  return fail(lastError, attempts)
}
