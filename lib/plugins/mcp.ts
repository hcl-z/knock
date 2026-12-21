import type { LoadedPlugin } from './loader'
import type { PluginMcpServer } from './types'

export type McpServerDescriptor = {
  id: string
  pluginId: string
  pluginTitle: string
  name: string
  transport: 'stdio' | 'http'
  command?: string
  args: string[]
  env: Record<string, string>
  url?: string
}

export type McpRegistry = {
  servers: McpServerDescriptor[]
  issues: string[]
}

const SHELL_META = /[\s;|&$`<>()]/

export function buildMcpRegistry(plugins: LoadedPlugin[]): McpRegistry {
  const servers: McpServerDescriptor[] = []
  const issues: string[] = []
  for (const plugin of plugins) {
    const manifest = plugin.package.manifest
    const declared = manifest.mcp ?? []
    if (declared.length === 0) continue
    if (manifest.capabilities.mcp !== true) {
      issues.push(`${manifest.id}: 缺少 mcp 能力`)
      continue
    }
    for (const server of declared) {
      const problem = validateServer(server)
      if (problem) {
        issues.push(`${manifest.id}/${server.name}: ${problem}`)
        continue
      }
      servers.push({
        id: `${manifest.id}:${server.name}`,
        pluginId: manifest.id,
        pluginTitle: manifest.title,
        name: server.name,
        transport: server.transport,
        command: server.command,
        args: server.args ?? [],
        env: server.env ?? {},
        url: server.url,
      })
    }
  }
  return { servers, issues }
}

function validateServer(server: PluginMcpServer): string | null {
  if (server.transport === 'stdio') {
    if (!server.command || !server.command.trim() || SHELL_META.test(server.command)) return "stdio 服务器需要不含 shell 元字符的 command"
    if (server.url) return "stdio 服务器不能声明 url"
    if (server.args && server.args.some((arg) => arg.includes('\0'))) return "args 含非法字符"
    return null
  }
  if (server.transport === 'http') {
    if (!server.url || !/^https?:\/\/[^\s/]+/.test(server.url)) return "http 服务器需要合法的 url"
    if (server.command) return "http 服务器不能声明 command"
    return null
  }
  return "不支持的 transport"
}

export type McpPermissionStore = Record<string, { confirmedAt: number }>

export function parseMcpPermissions(raw: string | null): McpPermissionStore {
  if (!raw) return {}
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return {}
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  const store: McpPermissionStore = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (typeof entry !== 'object' || entry === null) continue
    const confirmedAt = (entry as Record<string, unknown>).confirmedAt
    if (typeof confirmedAt !== 'number' || !Number.isFinite(confirmedAt) || confirmedAt <= 0) continue
    store[key] = { confirmedAt }
  }
  return store
}

export function serializeMcpPermissions(store: McpPermissionStore): string {
  return JSON.stringify(store)
}

export function confirmMcpServer(store: McpPermissionStore, id: string, now: number): McpPermissionStore {
  return { ...store, [id]: { confirmedAt: now } }
}

export function revokeMcpServer(store: McpPermissionStore, id: string): McpPermissionStore {
  if (!(id in store)) return store
  const next = { ...store }
  delete next[id]
  return next
}

export function isMcpServerConfirmed(store: McpPermissionStore, id: string): boolean {
  return Boolean(store[id])
}

export function mcpPermissionSummary(servers: McpServerDescriptor[]): string[] {
  return servers.map((server) =>
    server.transport === 'stdio'
      ? `${server.pluginTitle} · ${server.name}（stdio：${server.command}）`
      : `${server.pluginTitle} · ${server.name}（http：${server.url}）`,
  )
}

export type McpRequest = {
  id: number
  method: string
  params?: unknown
}

export type McpTransport = (request: McpRequest, signal?: AbortSignal) => Promise<unknown>

export type McpTool = {
  name: string
  description?: string
  inputSchema?: Record<string, unknown>
}

export type McpSession = {
  initialize(signal?: AbortSignal): Promise<unknown>
  listTools(signal?: AbortSignal): Promise<McpTool[]>
  callTool(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<unknown>
}

export function createMcpSession(transport: McpTransport): McpSession {
  let nextId = 0
  async function request(method: string, params?: unknown, signal?: AbortSignal): Promise<unknown> {
    const id = ++nextId
    return transport({ id, method, params }, signal)
  }
  return {
    initialize(signal) {
      return request(
        'initialize',
        {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'nsh-launcher', version: '1.0.0' },
        },
        signal,
      )
    },
    async listTools(signal) {
      const result = await request('tools/list', {}, signal)
      const tools = (result as { tools?: unknown } | null)?.tools
      return Array.isArray(tools) ? (tools as McpTool[]) : []
    },
    callTool(name, args, signal) {
      return request('tools/call', { name, arguments: args }, signal)
    },
  }
}
