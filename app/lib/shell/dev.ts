import { readFile, readdir } from 'fs/promises'
import { homedir } from 'os'
import { join } from 'path'
import { discoverManifest } from '../plugins/discover'
import type { LoadedPlugin } from '../plugins/loader'
import { devPlugins, log, showToast } from './state'
import { applyPluginList } from './background'

function devDir(): string | null {
  try {
    return join(homedir(), '.knock', 'dev')
  } catch {
    return null
  }
}

const DEV_DIR = devDir()

type SessionFile = {
  pluginId: string
  url: string
  token: string
}

type DevEntry = {
  url: string
  token: string
  revision: number
  error: string | null
  signature: string
  plugin: LoadedPlugin | null
  failures: number
  dismissed?: boolean
}

const entries = new Map<string, DevEntry>()
let polling = false
let timer: ReturnType<typeof setInterval> | null = null

function isLoopback(url: string): boolean {
  return /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(url)
}

async function fetchWithToken(url: string, token: string, path: string, init: RequestInit = {}) {
  return fetch(`${url}${path}`, {
    ...init,
    headers: { ...(init.headers ?? {}), 'x-knock-token': token },
  })
}

async function loadDevPlugin(session: SessionFile, revision: number): Promise<LoadedPlugin> {
  const manifestResponse = await fetchWithToken(session.url, session.token, '/manifest')
  if (!manifestResponse.ok) throw new Error(`manifest HTTP ${manifestResponse.status}`)
  const manifestText = await manifestResponse.text()
  let manifestValue: unknown
  try {
    manifestValue = JSON.parse(manifestText)
  } catch (error) {
    throw new Error(`plugin.json 不是合法 JSON：${String(error)}`)
  }
  const discovered = discoverManifest(manifestValue, {
    manifestPath: `dev:${session.pluginId}`,
    source: 'dev',
    installedAt: Date.now(),
  })
  if (!discovered.plugin) {
    throw new Error(discovered.issues.map((item) => item.message).join('；') || 'manifest 校验失败')
  }
  const manifest = discovered.plugin.manifest
  if (manifest.id !== session.pluginId) throw new Error('manifest id 与会话不一致')
  const bundlesResponse = await fetchWithToken(session.url, session.token, '/bundles')
  if (!bundlesResponse.ok) throw new Error(`bundles HTTP ${bundlesResponse.status}`)
  const rawBundles = (await bundlesResponse.json()) as Record<string, unknown>
  const bundles: Record<string, string> = {}
  for (const command of manifest.commands) {
    const source = rawBundles[command.name]
    if (typeof source !== 'string') throw new Error(`缺少命令 ${command.name} 的 bundle`)
    bundles[command.name] = source
  }
  for (const widget of manifest.widgets ?? []) {
    const source = rawBundles[`widget:${widget.name}`]
    if (typeof source === 'string') bundles[`widget:${widget.name}`] = source
  }
  if (manifest.resources && typeof rawBundles.resources === 'string') bundles.resources = rawBundles.resources
  return {
    package: discovered.plugin,
    dir: '',
    bundles,
    dev: { url: session.url, token: session.token, revision, error: null },
  }
}

function applyEntries() {
  const list = [...entries.values()]
    .map((entry) => entry.plugin)
    .filter((plugin): plugin is LoadedPlugin => plugin !== null)
  const previous = new Map(devPlugins().map((plugin) => [plugin.package.manifest.id, plugin]))
  const changed =
    list.length !== previous.size ||
    list.some((plugin) => {
      const old = previous.get(plugin.package.manifest.id)
      return !old || old.dev?.revision !== plugin.dev?.revision || old !== plugin
    })
  devPlugins.set(list)
  if (changed) applyPluginList()
}

async function syncSession(session: SessionFile, current: DevEntry | undefined) {
  const stateResponse = await fetchWithToken(session.url, session.token, '/state')
  if (!stateResponse.ok) throw new Error(`state HTTP ${stateResponse.status}`)
  const state = (await stateResponse.json()) as { revision?: number; error?: string | null; pluginId?: string }
  if (state.pluginId && state.pluginId !== session.pluginId) throw new Error('会话 pluginId 不一致')
  const revision = typeof state.revision === 'number' ? state.revision : 0
  const error = typeof state.error === 'string' && state.error ? state.error : null
  const signature = `${revision}:${error ?? ''}:${session.url}:${session.token}`
  if (current && current.signature === signature) {
    current.failures = 0
    return
  }
  if (current?.dismissed && error) {
    current.signature = signature
    return
  }
  if (error) {
    if (current) {
      current.signature = signature
      current.url = session.url
      current.token = session.token
      current.error = error
      current.failures = 0
      showToast(`插件 ${session.pluginId} 构建失败`, 'err')
      log(`开发插件 ${session.pluginId} 构建失败：${error}`)
      return
    }
    entries.set(session.pluginId, {
      url: session.url,
      token: session.token,
      revision,
      error,
      signature,
      plugin: null,
      failures: 0,
    })
    showToast(`插件 ${session.pluginId} 构建失败`, 'err')
    log(`开发插件 ${session.pluginId} 构建失败：${error}`)
    return
  }
  const plugin = await loadDevPlugin(session, revision)
  const previous = current?.plugin ?? null
  entries.set(session.pluginId, {
    url: session.url,
    token: session.token,
    revision,
    error: null,
    signature,
    plugin,
    failures: 0,
    dismissed: false,
  })
  const title = plugin.package.manifest.title
  log(`开发插件 ${session.pluginId} rev ${revision}`)
  if (!previous) showToast(`已连接开发插件：${title}`)
  else if (current?.revision !== revision) showToast(`开发插件已更新：${title} rev ${revision}`)
  else showToast(`已重新连接开发插件：${title}`)
  applyEntries()
}

async function pollOnce() {
  if (polling || !DEV_DIR) return
  polling = true
  try {
    const names = await readdir(DEV_DIR).catch(() => [] as string[])
    const seen = new Set<string>()
    for (const name of names.sort()) {
      if (!name.endsWith('.json')) continue
      const raw = await readFile(join(DEV_DIR, name), 'utf8').catch(() => null)
      if (!raw) continue
      let value: unknown
      try {
        value = JSON.parse(raw)
      } catch {
        continue
      }
      if (typeof value !== 'object' || value === null) continue
      const record = value as Record<string, unknown>
      const pluginId = typeof record.pluginId === 'string' ? record.pluginId : ''
      const url = typeof record.url === 'string' ? record.url : ''
      const token = typeof record.token === 'string' ? record.token : ''
      if (!pluginId || !token || !isLoopback(url)) continue
      if (seen.has(pluginId)) continue
      seen.add(pluginId)
      const session: SessionFile = { pluginId, url, token }
      const current = entries.get(pluginId)
      try {
        await syncSession(session, current)
      } catch (error) {
        const failures = (current?.failures ?? 0) + 1
        if (current) {
          current.failures = failures
          if (failures >= 3) {
            const title = current.plugin?.package.manifest.title
            entries.delete(pluginId)
            log(`开发插件 ${pluginId} 已断开：${String(error)}`)
            if (title) showToast(`已断开开发插件：${title}`, 'err')
            applyEntries()
          }
        } else if (failures >= 3) {
          entries.set(pluginId, {
            url,
            token,
            revision: 0,
            error: String(error),
            signature: `fail:${failures}`,
            plugin: null,
            failures,
          })
        }
      }
    }
    for (const pluginId of [...entries.keys()]) {
      if (seen.has(pluginId)) continue
      const title = entries.get(pluginId)?.plugin?.package.manifest.title
      entries.delete(pluginId)
      log(`开发插件 ${pluginId} 已移除`)
      if (title) showToast(`已断开开发插件：${title}`, 'err')
      applyEntries()
    }
  } finally {
    polling = false
  }
}

export function disconnectDevPlugin(pluginId: string) {
  const entry = entries.get(pluginId)
  if (!entry) return
  const title = entry.plugin?.package.manifest.title
  entry.dismissed = true
  entry.plugin = null
  applyEntries()
  log(`已断开开发插件 ${pluginId}`)
  if (title) showToast(`已断开开发插件：${title}`, 'err')
}

export function startDevWatch() {
  if (timer || !DEV_DIR) return
  void pollOnce()
  timer = setInterval(() => {
    void pollOnce()
  }, 700)
}

export function stopDevWatch() {
  if (timer) clearInterval(timer)
  timer = null
}
