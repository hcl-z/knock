import { host } from 'nsh'
import { commandContext } from './context'

export type PluginMode = 'view' | 'no-view' | 'menu-bar' | 'widget' | 'service'

export type PluginPlatform = 'macos' | 'windows' | 'linux'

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

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }

export type PluginEffectRun = {
  pluginId?: string
  command: string
  arguments?: Record<string, string | boolean>
  context?: Record<string, JsonValue>
  background?: boolean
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
  metadata?: { subtitle?: string | null }
  notify?: { title: string; body?: string; id?: string }
}

export type PluginResult<T = unknown> =
  | { ok: true; value: T; effect?: PluginEffect }
  | { ok: false; error: PluginError }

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

export type MenuBarItem = {
  id: string
  title: string
  subtitle?: string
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

export type ThrownPluginError = Error & PluginError

export function mapErrorCode(code: string): PluginErrorCode {
  if (code === 'ERR_ACCESS_DENIED') return 'capability-denied'
  if (code === 'ERR_FEATURE_UNAVAILABLE_ON_PLATFORM') return 'unsupported'
  if (code === 'ETIMEDOUT') return 'timeout'
  if (code === 'cancelled' || code === 'timeout' || code === 'invalid-arguments' || code === 'capability-denied') return code
  if (code === 'unsupported' || code === 'not-found' || code === 'conflict' || code === 'invalid-output') return code
  return 'failed'
}

export function toPluginError(error: unknown): PluginError {
  if (typeof error === 'object' && error !== null) {
    const record = error as { code?: unknown; message?: unknown; pluginId?: unknown; commandName?: unknown; retryable?: unknown }
    const code = typeof record.code === 'string' ? mapErrorCode(record.code) : 'failed'
    const message = typeof record.message === 'string' ? record.message : String(error)
    return {
      code,
      message,
      ...(typeof record.pluginId === 'string' ? { pluginId: record.pluginId } : {}),
      ...(typeof record.commandName === 'string' ? { commandName: record.commandName } : {}),
      ...(typeof record.retryable === 'boolean' ? { retryable: record.retryable } : {}),
    }
  }
  return { code: 'failed', message: String(error) }
}

export function thrownError(error: unknown): ThrownPluginError {
  if (error instanceof Error && typeof (error as ThrownPluginError).code === 'string') {
    return error as ThrownPluginError
  }
  const mapped = toPluginError(error)
  const out = new Error(mapped.message) as ThrownPluginError
  out.code = mapped.code
  if (mapped.pluginId !== undefined) out.pluginId = mapped.pluginId
  if (mapped.commandName !== undefined) out.commandName = mapped.commandName
  if (mapped.retryable !== undefined) out.retryable = mapped.retryable
  return out
}

export function ok<T>(value: T, effect?: PluginEffect): PluginResult<T> {
  return effect ? { ok: true, value, effect } : { ok: true, value }
}

export function fail(
  code: PluginErrorCode | (string & {}),
  message: string,
  extra: Partial<PluginError> = {},
): PluginResult<never> {
  return { ok: false, error: { code, message, ...extra } }
}

export async function callHost<T>(name: string, data: Record<string, unknown> = {}): Promise<T> {
  try {
    const raw = (await host.call(name, data)) as { ok?: boolean; value?: T; error?: PluginError } | T
    if (raw && typeof raw === 'object' && 'ok' in (raw as Record<string, unknown>)) {
      const envelope = raw as { ok: boolean; value?: T; error?: PluginError }
      if (envelope.ok) return envelope.value as T
      throw thrownError(envelope.error ?? { code: 'failed', message: '宿主调用失败' })
    }
    return raw as T
  } catch (error) {
    throw thrownError(error)
  }
}

export async function report(result: PluginResult): Promise<void> {
  try {
    await host.call('result', result)
  } catch (error) {
    throw thrownError(error)
  }
}

export async function runNoView(
  handler: (context: ReturnType<typeof commandContext>) => Promise<PluginResult> | PluginResult,
): Promise<void> {
  let result: PluginResult
  try {
    const value = await handler(commandContext())
    result = value ?? ok(null)
  } catch (error) {
    result = { ok: false, error: toPluginError(error) }
  }
  try {
    await report(result)
  } catch {}
}
