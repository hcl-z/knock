import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { getMarketPlugin, parseMarketIndex, planMarketInstall, searchMarket, type InstallPlan, type MarketPlugin } from '../plugins/market'
import { auditStatusFor, parseTrustConfig, verifyPackageTrust } from '../plugins/trust'
import { installVersion } from '../plugins/versions'
import { readZip } from '../plugins/install'
import {
  actionsOpen,
  dataRoot,
  dockOpen,
  marketBusy,
  marketCategory,
  marketError,
  marketIndex,
  marketListSelected,
  marketLoading,
  marketNotice,
  marketQuery,
  marketSelected,
  marketTab,
  plugins,
  pluginsRoot,
  resetLauncher,
  showLauncher,
  showToast,
  trustConfig,
  view,
  visible,
} from './state'
import { installFs } from './install'
import { CATEGORY_ORDER, categoryLabelsOf } from './catalog'
import { loadPlugins } from './background'

export const MARKET_INDEX_URL = 'https://raw.githubusercontent.com/hcl-z/knock-plugins/main/marketplace.json'
export const marketCacheFile = dataRoot ? join(dataRoot, 'market-cache.json') : null
export const trustFile = dataRoot ? join(dataRoot, 'trust.json') : null

export async function loadTrustConfig() {
  const raw = trustFile ? await readFile(trustFile, 'utf8').catch(() => null) : null
  trustConfig.set(parseTrustConfig(typeof raw === 'string' ? raw : null))
}

export const AUDIT_LABELS: Record<string, string> = {
  approved: '审核通过',
  pending: '审核中',
  rejected: '审核未通过',
  unreviewed: '未审核',
}

export function marketTrustSummary(entry: MarketPlugin): { text: string; ok: boolean } {
  const config = trustConfig()
  if (config.revocations.revokedPackages.includes(entry.hash.toLowerCase())) return { text: '该包已被撤销', ok: false }
  const audit = auditStatusFor(config, entry.hash)
  if (audit === 'rejected') return { text: '审核未通过', ok: false }
  if (config.requireAudit && audit !== 'approved') return { text: `审核状态：${AUDIT_LABELS[audit]}`, ok: false }
  if (config.roots.length === 0) return { text: '未配置信任根（trust.json），安装时跳过签名校验', ok: true }
  const signed = (entry.signatures ?? []).length > 0
  return {
    text: `${signed ? '已签名' : '未签名'} · ${AUDIT_LABELS[audit]} · ${config.roots.length} 个信任根`,
    ok: signed || !config.requireAudit,
  }
}

export async function verifyMarketTrust(entry: MarketPlugin): Promise<string | null> {
  const config = trustConfig()
  if (config.revocations.revokedPackages.includes(entry.hash.toLowerCase())) return '该包已被撤销'
  const audit = auditStatusFor(config, entry.hash)
  if (audit === 'rejected') return '审核未通过'
  if (config.requireAudit && audit !== 'approved') return `审核未通过（${AUDIT_LABELS[audit]}）`
  if (config.roots.length === 0) return null
  const subject = { id: entry.id, version: entry.version, build: entry.build, hash: entry.hash, publisher: entry.author }
  const result = await verifyPackageTrust(subject, {
    roots: config.roots,
    revocations: config.revocations,
    signatures: entry.signatures ?? [],
    audit,
    requireAudit: config.requireAudit,
  })
  return result.ok ? null : result.error
}

async function fetchMarketIndex(): Promise<string> {
  const response = await fetch(`${MARKET_INDEX_URL}?t=${Date.now()}`)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.text()
}

async function readMarketCache(): Promise<string | null> {
  if (!marketCacheFile) return null
  return (await readFile(marketCacheFile, 'utf8').catch(() => null)) ?? null
}

let marketLoadSeq = 0

export async function loadMarketIndex() {
  const seq = ++marketLoadSeq
  marketError.set('')
  marketLoading.set(true)
  try {
    let raw: string
    try {
      raw = await fetchMarketIndex()
    } catch (error) {
      if (seq !== marketLoadSeq) return
      const cached = await readMarketCache()
      const parsed = parseMarketIndex(cached)
      if (!parsed.ok) {
        marketIndex.set(null)
        marketError.set(`市场索引加载失败：${String(error)}`)
        return
      }
      marketIndex.set(parsed.index)
      marketError.set(`市场索引加载失败，已使用本地缓存：${String(error)}`)
      return
    }
    if (seq !== marketLoadSeq) return
    const parsed = parseMarketIndex(raw)
    if (!parsed.ok) {
      marketIndex.set(null)
      marketError.set(`市场索引无效：${parsed.error}`)
      return
    }
    marketIndex.set(parsed.index)
    if (marketCacheFile) void writeFile(marketCacheFile, raw).catch(() => {})
  } finally {
    if (seq === marketLoadSeq) marketLoading.set(false)
  }
}

export function openMarket() {
  marketQuery.set('')
  marketSelected.set(null)
  marketNotice.set('')
  marketTab.set('discover')
  marketCategory.set('全部')
  marketListSelected.set(0)
  if (marketIndex() === null) marketLoading.set(true)
  actionsOpen.set(false)
  dockOpen.set(false)
  if (!visible()) {
    resetLauncher()
    showLauncher()
  }
  view.set('market')
  void loadTrustConfig()
  void loadMarketIndex()
}

export function closeMarket() {
  view.set('launcher')
}

export function openMarketDetail(id: string) {
  openMarket()
  marketSelected.set(id)
}

export const MARKET_ACTION_LABELS: Record<string, string> = {
  install: '安装',
  update: '更新',
  reinstall: '重新安装',
}

export function selectedMarketEntry(): MarketPlugin | null {
  const id = marketSelected()
  const index = marketIndex()
  return id && index ? getMarketPlugin(index, id) : null
}

export function selectedMarketPlan(): InstallPlan | null {
  const entry = selectedMarketEntry()
  return entry ? planMarketInstall(entry, installedVersionOf(entry.id)) : null
}

export function marketInstalledCount(): number {
  const index = marketIndex()
  if (!index) return 0
  const ids = new Set(index.plugins.map((entry) => entry.id))
  return plugins().filter((plugin) => ids.has(plugin.package.manifest.id)).length
}

export function marketCategories(): string[] {
  const index = marketIndex()
  const seen = new Set<string>()
  for (const entry of index?.plugins ?? []) {
    for (const label of categoryLabelsOf(entry)) seen.add(label)
  }
  const ordered = CATEGORY_ORDER.filter((label) => label === '全部' || seen.has(label))
  const extras = Array.from(seen).filter((label) => !ordered.includes(label)).sort((a, b) => a.localeCompare(b))
  return [...ordered, ...extras]
}

export function marketPlugins(): MarketPlugin[] {
  const index = marketIndex()
  if (!index) return []
  const installed = new Set(plugins().map((plugin) => plugin.package.manifest.id))
  const category = marketCategory()
  const list = searchMarket(index, marketQuery(), { limit: 500 }).filter(
    (entry) => category === '全部' || categoryLabelsOf(entry).includes(category),
  )
  return marketTab() === 'installed' ? list.filter((entry) => installed.has(entry.id)) : list
}

export function marketListCurrent(): MarketPlugin | null {
  const list = marketPlugins()
  if (list.length === 0) return null
  return list[Math.max(0, Math.min(marketListSelected(), list.length - 1))] ?? null
}

export function moveMarketSelection(delta: number) {
  const count = marketPlugins().length
  if (count === 0) return
  const current = Math.max(0, Math.min(marketListSelected(), count - 1))
  marketListSelected.set((current + delta + count) % count)
}

export function installedVersionOf(pluginId: string): { version: string; build: number } | null {
  const plugin = plugins().find((item) => item.package.manifest.id === pluginId)
  if (!plugin) return null
  const manifest = plugin.package.manifest
  return { version: manifest.version, build: manifest.build }
}

export async function installMarketPlugin(entry: MarketPlugin) {
  if (marketBusy()) return
  const plan = planMarketInstall(entry, installedVersionOf(entry.id))
  if (!plan.ok) {
    showToast(plan.error, 'err')
    return
  }
  const trustError = await verifyMarketTrust(entry)
  if (trustError) {
    marketNotice.set(`信任校验失败：${trustError}`)
    showToast(`信任校验失败：${trustError}`, 'err')
    return
  }
  marketBusy.set(entry.id)
  marketNotice.set('')
  try {
    const response = await fetch(entry.downloadUrl)
    if (!response.ok) throw new Error(`下载失败：HTTP ${response.status}`)
    const bytes = new Uint8Array(await response.arrayBuffer())
    const files = readZip(bytes)
    const result = await installVersion(files, { root: pluginsRoot ?? '', fs: installFs, expectedHash: entry.hash })
    if (!result.ok) throw new Error(result.error)
    showToast(plan.action === 'update' ? `已更新 ${entry.title}` : `已安装 ${entry.title}`)
    marketNotice.set(plan.action === 'update' ? `已更新到 ${entry.version}` : `已安装 ${entry.version}`)
    await loadPlugins()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    marketNotice.set(`安装失败：${message}`)
    showToast(`安装失败：${message}`, 'err')
  } finally {
    marketBusy.set(null)
  }
}
