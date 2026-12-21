import type { LoadedPlugin } from '../plugins/loader'

function normalize(data: unknown, commandName: string): Record<string, unknown> {
  if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
    return { command: commandName, ...(data as Record<string, unknown>) }
  }
  return { command: commandName, level: 'log', args: [data] }
}

export function forwardPluginLog(plugin: LoadedPlugin, commandName: string, data: unknown) {
  const payload = normalize(data, commandName)
  if (plugin.dev) {
    void fetch(`${plugin.dev.url}/log`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-knock-token': plugin.dev.token },
      body: JSON.stringify(payload),
    }).catch(() => {})
    return
  }
  const level = typeof payload.level === 'string' ? payload.level : 'log'
  const args = Array.isArray(payload.args) ? (payload.args as unknown[]) : [payload.args]
  console.log(`[plugin ${plugin.package.manifest.id}:${commandName}:${level}]`, ...args)
}
