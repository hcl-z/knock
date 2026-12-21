import { host } from 'nsh'
import type { PluginResult, TriggerPayload } from './plugins/types'

export type PluginCommandContext = {
  pluginId: string
  commandName: string
  mode: string
  arguments: Record<string, string | boolean>
  preferences: Record<string, string | boolean>
  trigger: TriggerPayload | null
  background: boolean
}

export function commandContext(): PluginCommandContext {
  const params = host.params as Record<string, unknown>
  const record = (value: unknown): Record<string, string | boolean> =>
    typeof value === 'object' && value !== null ? (value as Record<string, string | boolean>) : {}
  return {
    pluginId: String(params.pluginId ?? ''),
    commandName: String(params.commandName ?? ''),
    mode: String(params.mode ?? 'view'),
    arguments: record(params.arguments),
    preferences: record(params.preferences),
    trigger: typeof params.trigger === 'object' && params.trigger !== null ? (params.trigger as TriggerPayload) : null,
    background: params.background === true,
  }
}

export async function report(result: PluginResult): Promise<void> {
  await host.call('result', result)
}

export async function runNoView(
  handler: (context: PluginCommandContext) => Promise<PluginResult> | PluginResult,
): Promise<void> {
  let result: PluginResult
  try {
    result = await handler(commandContext())
  } catch (error) {
    result = { ok: false, error: { code: 'failed', message: error instanceof Error ? error.message : String(error) } }
  }
  try {
    await report(result)
  } catch (error) {
    console.log(`report failed: ${String(error)}`)
  }
}
