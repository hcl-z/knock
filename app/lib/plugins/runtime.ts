import { preferenceDefinitions } from './preferences'
import type {
  CommandContext,
  CommandInvocation,
  PluginCommand,
  PluginError,
  PluginErrorCode,
  PluginManifest,
  PluginMode,
  PluginResult,
} from './types'

export const DEFAULT_TIMEOUT_MS = 30_000

export function parseDuration(value: string): number | null {
  const match = /^(\d+)(ms|s|m|h)$/.exec(value.trim())
  if (!match) return null
  const amount = Number(match[1])
  const unit = match[2]
  if (!Number.isFinite(amount) || amount <= 0) return null
  if (unit === 'ms') return amount
  if (unit === 's') return amount * 1000
  if (unit === 'm') return amount * 60_000
  return amount * 3_600_000
}

export function pluginError(
  code: PluginErrorCode | (string & {}),
  message: string,
  extra: Partial<PluginError> = {},
): PluginError {
  return { code, message, ...extra }
}

export function failed(error: PluginError): PluginResult<never> {
  return { ok: false, error }
}

export function isPluginError(value: unknown): value is PluginError {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as PluginError).code === 'string' &&
    typeof (value as PluginError).message === 'string'
  )
}

export function resolveArguments(
  command: PluginCommand,
  values: Record<string, unknown> | undefined,
): PluginResult<Record<string, string | boolean>> {
  const resolved: Record<string, string | boolean> = {}
  for (const argument of command.arguments ?? []) {
    const value = values?.[argument.name]
    if (value === undefined || value === null || value === '') {
      if (argument.required) return failed(pluginError('invalid-arguments', `缺少参数 ${argument.name}`))
      if (argument.default !== undefined) resolved[argument.name] = argument.default
      continue
    }
    if (argument.type === 'checkbox') {
      if (typeof value !== 'boolean') return failed(pluginError('invalid-arguments', `参数 ${argument.name} 必须是布尔值`))
      resolved[argument.name] = value
      continue
    }
    if (typeof value !== 'string') return failed(pluginError('invalid-arguments', `参数 ${argument.name} 必须是字符串`))
    if (argument.type === 'dropdown') {
      const allowed = (argument.data ?? []).map((item) => item.value)
      if (!allowed.includes(value)) return failed(pluginError('invalid-arguments', `参数 ${argument.name} 不在可选项中`))
    }
    resolved[argument.name] = value
  }
  for (const key of Object.keys(values ?? {})) {
    if (!(command.arguments ?? []).some((argument) => argument.name === key)) {
      return failed(pluginError('invalid-arguments', `未知参数 ${key}`))
    }
  }
  return { ok: true, value: resolved }
}

export function resolvePreferences(
  manifest: Pick<PluginManifest, 'preferences'>,
  command: Pick<PluginCommand, 'preferences'>,
  values: Record<string, unknown> | undefined,
): Record<string, string | boolean> {
  const resolved: Record<string, string | boolean> = {}
  for (const definition of preferenceDefinitions(manifest, command)) {
    const value = values?.[definition.name]
    if (typeof value === 'string' || typeof value === 'boolean') resolved[definition.name] = value
    else if (definition.default !== undefined) resolved[definition.name] = definition.default
  }
  return resolved
}

export function createCommandContext(
  invocation: CommandInvocation,
  mode: PluginMode,
  options: { preferences?: Record<string, string | boolean>; timeoutMs?: number } = {},
): { context: CommandContext; cancel: (reason?: string) => void; dispose: () => void } {
  const controller = new AbortController()
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const timer = setTimeout(() => {
    if (!controller.signal.aborted) controller.abort('timeout')
  }, timeoutMs)
  const dispose = () => clearTimeout(timer)
  const cancel = (reason = 'cancelled') => {
    if (!controller.signal.aborted) controller.abort(reason)
    dispose()
  }
  const context: CommandContext = {
    pluginId: invocation.pluginId,
    commandName: invocation.commandName,
    mode,
    arguments: invocation.arguments ?? {},
    preferences: options.preferences ?? {},
    launchContext: invocation.launchContext,
    input: invocation.input ?? null,
    background: invocation.background ?? false,
    signal: controller.signal,
  }
  return { context, cancel, dispose }
}

export async function runCommand(
  handler: (context: CommandContext) => Promise<PluginResult | void> | PluginResult | void,
  context: CommandContext,
): Promise<PluginResult> {
  try {
    const result = await handler(context)
    if (context.signal.aborted) {
      return failed(pluginError(context.signal.reason === 'timeout' ? 'timeout' : 'cancelled', '命令已取消'))
    }
    if (result === undefined) return { ok: true, value: null }
    return result
  } catch (error) {
    if (context.signal.aborted) {
      return failed(pluginError(context.signal.reason === 'timeout' ? 'timeout' : 'cancelled', '命令已取消'))
    }
    if (isPluginError(error)) return failed(error)
    return failed(pluginError('failed', error instanceof Error ? error.message : String(error)))
  }
}

export type JsonSchema = {
  type?: string
  properties?: Record<string, JsonSchema>
  required?: string[]
  items?: JsonSchema
  enum?: unknown[]
  additionalProperties?: boolean
}

export function validateJsonSchema(schema: JsonSchema, value: unknown, path = ''): string | null {
  const at = path || '$'
  if (schema.enum && !schema.enum.some((item) => item === value)) return `${at} 不在枚举范围内`
  if (schema.type) {
    const ok =
      schema.type === 'object'
        ? typeof value === 'object' && value !== null && !Array.isArray(value)
        : schema.type === 'array'
          ? Array.isArray(value)
          : schema.type === 'integer'
            ? Number.isInteger(value)
            : schema.type === 'number'
              ? typeof value === 'number'
              : schema.type === 'string'
                ? typeof value === 'string'
                : schema.type === 'boolean'
                  ? typeof value === 'boolean'
                  : schema.type === 'null'
                    ? value === null
                    : true
    if (!ok) return `${at} 必须是 ${schema.type}`
  }
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const record = value as Record<string, unknown>
    for (const key of schema.required ?? []) {
      if (!(key in record)) return `${at}.${key} 是必填项`
    }
    if (schema.properties) {
      for (const [key, child] of Object.entries(schema.properties)) {
        if (key in record) {
          const error = validateJsonSchema(child, record[key], `${path}.${key}`)
          if (error) return error
        }
      }
    }
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(record)) {
        if (!schema.properties || !(key in schema.properties)) return `${at}.${key} 不是允许的字段`
      }
    }
  }
  if (Array.isArray(value) && schema.items) {
    for (let index = 0; index < value.length; index++) {
      const error = validateJsonSchema(schema.items, value[index], `${path}[${index}]`)
      if (error) return error
    }
  }
  return null
}
