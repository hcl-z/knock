import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { parseMarketIndex, planMarketInstall, type MarketPlugin } from '../plugins/market'
import { auditStatusFor, parseTrustConfig, verifyPackageTrust } from '../plugins/trust'
import { installVersion } from '../plugins/versions'
import { readZip } from '../plugins/install'
import {
  actionsOpen,
  dataRoot,
  marketBusy,
  marketError,
  marketIndex,
  marketNotice,
  marketQuery,
  marketSelected,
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

export async function loadMarketIndex() {
  marketError.set('')
  let raw: string
  try {
    raw = await fetchMarketIndex()
  } catch (error) {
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
  const parsed = parseMarketIndex(raw)
  if (!parsed.ok) {
    marketIndex.set(null)
    marketError.set(`市场索引无效：${parsed.error}`)
    return
  }
  marketIndex.set(parsed.index)
  if (marketCacheFile) void writeFile(marketCacheFile, raw).catch(() => {})
}

export function openMarket() {
  marketQuery.set('')
  marketSelected.set(null)
  marketNotice.set('')
  actionsOpen.set(false)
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
