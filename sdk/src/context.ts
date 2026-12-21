import { host } from 'nsh'
import process from 'process'
import type { PluginInput, PluginMode, PluginPlatform } from './protocol'

export type PluginCommandContext<TInput = PluginInput> = {
  pluginId: string
  commandName: string
  mode: PluginMode
  arguments: Record<string, string | boolean>
  preferences: Record<string, string | boolean>
  input: TInput | null
  background: boolean
  launchContext: Record<string, unknown>
}

export type LaunchType = 'user' | 'background' | 'menu' | 'trigger' | 'run' | 'deeplink'

export type Environment = {
  readonly pluginId: string
  readonly commandName: string
  readonly mode: PluginMode
  readonly background: boolean
  readonly launchType: LaunchType
  readonly platform: PluginPlatform
  readonly appearance: 'light' | 'dark'
  readonly isDevelopment: boolean
  readonly version: string
  readonly dataDir: string
  readonly cacheDir: string
  readonly homeDir: string
}

function paramsOf(): Record<string, unknown> {
  try {
    const raw = host.params as unknown
    return typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function valueRecord(value: unknown): Record<string, string | boolean> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  const out: Record<string, string | boolean> = {}
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (typeof item === 'string' || typeof item === 'boolean') out[key] = item
  }
  return out
}

function objectRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

export function commandContext<TInput = PluginInput>(): PluginCommandContext<TInput> {
  const params = paramsOf()
  const mode = typeof params.mode === 'string' ? (params.mode as PluginMode) : 'view'
  return {
    pluginId: typeof params.pluginId === 'string' ? params.pluginId : '',
    commandName: typeof params.commandName === 'string' ? params.commandName : '',
    mode,
    arguments: valueRecord(params.arguments),
    preferences: valueRecord(params.preferences),
    input: (params.input ?? null) as TInput | null,
    background: params.background === true,
    launchContext: objectRecord(params.launchContext),
  }
}

export function getPreferenceValues<T extends Record<string, string | boolean> = Record<string, string | boolean>>(): T {
  return commandContext().preferences as T
}

export function getArguments<T extends Record<string, string | boolean> = Record<string, string | boolean>>(): T {
  return commandContext().arguments as T
}

function platformOf(value: unknown): PluginPlatform {
  if (value === 'macos' || value === 'windows' || value === 'linux') return value
  const current = process.platform
  if (current === 'windows') return 'windows'
  if (current === 'linux') return 'linux'
  return 'macos'
}

function launchTypeOf(value: unknown, background: boolean): LaunchType {
  if (value === 'user' || value === 'background' || value === 'menu' || value === 'trigger' || value === 'run' || value === 'deeplink') {
    return value
  }
  return background ? 'background' : 'user'
}

const initialParams = paramsOf()
const initialContext = commandContext()
const initialEnv = objectRecord(initialParams.environment)
const platform = platformOf(initialEnv.platform)

export const environment: Environment = {
  pluginId: initialContext.pluginId,
  commandName: initialContext.commandName,
  mode: initialContext.mode,
  background: initialContext.background,
  launchType: launchTypeOf(initialEnv.launchType, initialContext.background),
  platform,
  appearance: initialEnv.appearance === 'dark' ? 'dark' : 'light',
  isDevelopment: initialEnv.isDevelopment === true,
  version: typeof initialEnv.version === 'string' ? initialEnv.version : '',
  dataDir: process.dataDir ?? (typeof initialEnv.dataDir === 'string' ? initialEnv.dataDir : ''),
  cacheDir: process.cacheDir ?? (typeof initialEnv.cacheDir === 'string' ? initialEnv.cacheDir : ''),
  homeDir:
    typeof initialEnv.homeDir === 'string' && initialEnv.homeDir
      ? initialEnv.homeDir
      : (process.env.HOME ?? process.env.USERPROFILE ?? ''),
}
