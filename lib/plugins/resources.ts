import type { LoadedPlugin } from './loader'

export type ResourceUri = {
  uri: string
  pluginId: string
  path: string
}

const PLUGIN_ID = /^[a-z0-9]+(?:[.-][a-z0-9]+)+$/

export function parseResourceUri(uri: string): ResourceUri | null {
  if (!uri.startsWith('plugin://')) return null
  const rest = uri.slice('plugin://'.length)
  const slash = rest.indexOf('/')
  if (slash <= 0) return null
  const pluginId = rest.slice(0, slash)
  if (!PLUGIN_ID.test(pluginId)) return null
  let path: string
  try {
    path = decodeURIComponent(rest.slice(slash + 1))
  } catch {
    return null
  }
  if (!path || path.startsWith('/') || path.includes('\\') || path.includes('\0')) return null
  const segments = path.split('/')
  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) return null
  return { uri: `plugin://${pluginId}/${path}`, pluginId, path }
}

export function buildResourceUri(pluginId: string, path: string): string {
  const clean = path
    .split('/')
    .filter((segment) => segment && segment !== '.' && segment !== '..')
    .map((segment) => encodeURIComponent(segment))
    .join('/')
  return `plugin://${pluginId}/${clean}`
}

export type ResourceDeclaration = {
  pluginId: string
  pluginTitle: string
  entry: string
  bundle: string | null
}

export type ResourceRegistry = {
  resources: ResourceDeclaration[]
  issues: string[]
}

export function buildResourceRegistry(plugins: LoadedPlugin[]): ResourceRegistry {
  const resources: ResourceDeclaration[] = []
  const issues: string[] = []
  for (const plugin of plugins) {
    const manifest = plugin.package.manifest
    if (!manifest.resources) continue
    if (manifest.capabilities.resources !== true) {
      issues.push(`${manifest.id}: 缺少 resources 能力`)
      continue
    }
    resources.push({
      pluginId: manifest.id,
      pluginTitle: manifest.title,
      entry: manifest.resources.entry,
      bundle: plugin.bundles.resources ?? null,
    })
  }
  return { resources, issues }
}

export type ResourceRequest = {
  uri: string
  pluginId: string
  path: string
  signal: AbortSignal
}

export type ResourceContent = {
  mimeType: string
  content: string | Uint8Array
  version?: string
  cacheTtlMs?: number
}

export type ResourceProvider = (request: ResourceRequest) => Promise<ResourceContent | null>

export type ResourceErrorCode = 'invalid-uri' | 'not-found' | 'capability-denied' | 'cancelled' | 'timeout' | 'failed'

export type ResourceReadResult =
  | { ok: true; content: ResourceContent; cached: boolean }
  | { ok: false; code: ResourceErrorCode; error: string }

export type ResourceCache = {
  get(uri: string): ResourceContent | null
  set(uri: string, content: ResourceContent): void
  clear(): void
  size(): number
}

export type ResourceCacheOptions = {
  ttlMs?: number
  maxEntries?: number
  maxBytes?: number
  now?: () => number
}

type ResourceCacheEntry = {
  content: ResourceContent
  expiresAt: number
  bytes: number
}

function contentBytes(content: ResourceContent): number {
  return typeof content.content === 'string' ? content.content.length : content.content.byteLength
}

export function createResourceCache(options: ResourceCacheOptions = {}): ResourceCache {
  const ttlMs = options.ttlMs ?? 60_000
  const maxEntries = options.maxEntries ?? 32
  const maxBytes = options.maxBytes ?? 1024 * 1024
  const now = options.now ?? (() => Date.now())
  const entries = new Map<string, ResourceCacheEntry>()
  let totalBytes = 0

  function remove(key: string) {
    const entry = entries.get(key)
    if (!entry) return
    entries.delete(key)
    totalBytes -= entry.bytes
  }

  function prune() {
    const current = now()
    for (const key of [...entries.keys()]) {
      const entry = entries.get(key)
      if (entry && entry.expiresAt <= current) remove(key)
    }
  }

  return {
    get(uri) {
      const entry = entries.get(uri)
      if (!entry) return null
      if (entry.expiresAt <= now()) {
        remove(uri)
        return null
      }
      return entry.content
    },
    set(uri, content) {
      prune()
      remove(uri)
      const bytes = contentBytes(content)
      if (bytes > maxBytes) return
      const ttl = content.cacheTtlMs ?? ttlMs
      entries.set(uri, { content, expiresAt: now() + ttl, bytes })
      totalBytes += bytes
      while (entries.size > maxEntries || totalBytes > maxBytes) {
        const oldest = entries.keys().next()
        if (oldest.done) break
        remove(oldest.value)
      }
    },
    clear() {
      entries.clear()
      totalBytes = 0
    },
    size() {
      prune()
      return entries.size
    },
  }
}

export type ResourceReadOptions = {
  plugins: LoadedPlugin[]
  provider: ResourceProvider
  cache?: ResourceCache
  timeoutMs?: number
}

function validContent(value: unknown): value is ResourceContent {
  if (typeof value !== 'object' || value === null) return false
  const content = value as Record<string, unknown>
  if (typeof content.mimeType !== 'string' || !content.mimeType) return false
  return typeof content.content === 'string' || content.content instanceof Uint8Array
}

export async function readResource(
  uri: string,
  options: ResourceReadOptions,
  externalSignal?: AbortSignal,
): Promise<ResourceReadResult> {
  const parsed = parseResourceUri(uri)
  if (!parsed) return { ok: false, code: 'invalid-uri', error: '资源 URI 不合法' }
  const plugin = options.plugins.find((item) => item.package.manifest.id === parsed.pluginId)
  if (!plugin) return { ok: false, code: 'not-found', error: '找不到插件' }
  const manifest = plugin.package.manifest
  if (!manifest.resources || manifest.capabilities.resources !== true) {
    return { ok: false, code: 'capability-denied', error: '插件没有声明资源提供器' }
  }
  if (externalSignal?.aborted) return { ok: false, code: 'cancelled', error: '资源读取已取消' }
  const cached = options.cache?.get(parsed.uri)
  if (cached) return { ok: true, content: cached, cached: true }
  const timeoutMs = options.timeoutMs ?? 15_000
  const controller = new AbortController()
  const forwardAbort = () => controller.abort('cancelled')
  externalSignal?.addEventListener('abort', forwardAbort)
  let timer: ReturnType<typeof setTimeout> | null = null
  const timeout = new Promise<{ kind: 'timeout' }>((resolve) => {
    timer = setTimeout(() => {
      controller.abort('timeout')
      resolve({ kind: 'timeout' })
    }, timeoutMs)
  })
  try {
    const call = Promise.resolve()
      .then(() => options.provider({ uri: parsed.uri, pluginId: parsed.pluginId, path: parsed.path, signal: controller.signal }))
      .then((content) => ({ kind: 'content' as const, content }))
      .catch((error: unknown) => ({ kind: 'error' as const, error }))
    const outcome = await Promise.race([call, timeout])
    if (externalSignal?.aborted) return { ok: false, code: 'cancelled', error: '资源读取已取消' }
    if (outcome.kind === 'timeout') return { ok: false, code: 'timeout', error: '资源读取超时' }
    if (outcome.kind === 'error') {
      return {
        ok: false,
        code: 'failed',
        error: outcome.error instanceof Error ? outcome.error.message : String(outcome.error),
      }
    }
    if (outcome.content === null) return { ok: false, code: 'not-found', error: '资源不存在' }
    if (!validContent(outcome.content)) return { ok: false, code: 'failed', error: '资源内容不合法' }
    options.cache?.set(parsed.uri, outcome.content)
    return { ok: true, content: outcome.content, cached: false }
  } finally {
    if (timer !== null) clearTimeout(timer)
    externalSignal?.removeEventListener('abort', forwardAbort)
  }
}
