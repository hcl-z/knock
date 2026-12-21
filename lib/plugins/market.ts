import { normalizeText, pinyinScore, subsequenceScore } from './pinyin'
import { compareVersions } from './versions'
import type { PackageSignature } from './trust'

export type MarketPlugin = {
  id: string
  name: string
  title: string
  description: string
  author: string
  version: string
  build: number
  icon?: string
  categories: string[]
  keywords: string[]
  permissions: string[]
  downloadUrl: string
  hash: string
  signatures?: PackageSignature[]
  size?: number
  minRuntime?: string
}

export type MarketIndex = {
  version: 1
  updatedAt?: string
  plugins: MarketPlugin[]
}

const ID = /^[a-z0-9]+(?:[.-][a-z0-9]+)+$/
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
const HASH = /^[a-f0-9]{64}$/i
const LOCAL_HTTP = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\//i

export function isAllowedDownloadUrl(url: string): boolean {
  if (/^https:\/\/[^\s]+$/i.test(url)) return true
  return LOCAL_HTTP.test(url)
}

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

export function parseMarketIndex(raw: string | unknown): { ok: true; index: MarketIndex } | { ok: false; error: string } {
  let value: unknown = raw
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw)
    } catch {
      return { ok: false, error: '市场索引不是合法 JSON' }
    }
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return { ok: false, error: '市场索引必须是对象' }
  const record = value as Record<string, unknown>
  if (record.version !== 1) return { ok: false, error: '只支持 version 1 市场索引' }
  if (!Array.isArray(record.plugins)) return { ok: false, error: 'plugins 必须是数组' }
  if (record.updatedAt !== undefined && typeof record.updatedAt !== 'string') return { ok: false, error: 'updatedAt 必须是字符串' }
  const plugins: MarketPlugin[] = []
  const seen = new Set<string>()
  for (let index = 0; index < record.plugins.length; index++) {
    const item = record.plugins[index]
    const at = `plugins[${index}]`
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return { ok: false, error: `${at} 必须是对象` }
    const entry = item as Record<string, unknown>
    if (typeof entry.id !== 'string' || !ID.test(entry.id)) return { ok: false, error: `${at}.id 不合法` }
    if (seen.has(entry.id)) return { ok: false, error: `${at}.id 重复` }
    seen.add(entry.id)
    for (const key of ['name', 'title', 'description', 'author']) {
      if (typeof entry[key] !== 'string' || !(entry[key] as string).trim()) return { ok: false, error: `${at}.${key} 必须是非空字符串` }
    }
    if (typeof entry.version !== 'string' || !VERSION.test(entry.version)) return { ok: false, error: `${at}.version 不合法` }
    if (!Number.isInteger(entry.build) || Number(entry.build) < 1) return { ok: false, error: `${at}.build 必须是正整数` }
    if (!strings(entry.categories)) return { ok: false, error: `${at}.categories 必须是字符串数组` }
    if (entry.keywords !== undefined && !strings(entry.keywords)) return { ok: false, error: `${at}.keywords 必须是字符串数组` }
    if (entry.permissions !== undefined && !strings(entry.permissions)) return { ok: false, error: `${at}.permissions 必须是字符串数组` }
    if (typeof entry.downloadUrl !== 'string' || !isAllowedDownloadUrl(entry.downloadUrl)) return { ok: false, error: `${at}.downloadUrl 必须是 https 地址` }
    if (typeof entry.hash !== 'string' || !HASH.test(entry.hash)) return { ok: false, error: `${at}.hash 必须是 sha256` }
    if (entry.size !== undefined && (typeof entry.size !== 'number' || entry.size < 0)) return { ok: false, error: `${at}.size 不合法` }
    if (entry.icon !== undefined && typeof entry.icon !== 'string') return { ok: false, error: `${at}.icon 必须是字符串` }
    if (entry.minRuntime !== undefined && typeof entry.minRuntime !== 'string') return { ok: false, error: `${at}.minRuntime 必须是字符串` }
    let signatures: PackageSignature[] | undefined
    if (entry.signatures !== undefined) {
      if (!Array.isArray(entry.signatures)) return { ok: false, error: `${at}.signatures 必须是数组` }
      signatures = []
      for (const item of entry.signatures) {
        if (typeof item !== 'object' || item === null) return { ok: false, error: `${at}.signatures 项不合法` }
        const sig = item as Record<string, unknown>
        if (typeof sig.keyId !== 'string' || !sig.keyId || typeof sig.algorithm !== 'string' || !sig.algorithm || typeof sig.value !== 'string' || !sig.value) {
          return { ok: false, error: `${at}.signatures 项不合法` }
        }
        signatures.push({ keyId: sig.keyId, algorithm: sig.algorithm, value: sig.value })
      }
    }
    plugins.push({
      id: entry.id,
      name: entry.name as string,
      title: entry.title as string,
      description: entry.description as string,
      author: entry.author as string,
      version: entry.version,
      build: Number(entry.build),
      icon: entry.icon as string | undefined,
      categories: entry.categories,
      keywords: (entry.keywords as string[] | undefined) ?? [],
      permissions: (entry.permissions as string[] | undefined) ?? [],
      downloadUrl: entry.downloadUrl,
      hash: entry.hash,
      signatures,
      size: entry.size as number | undefined,
      minRuntime: entry.minRuntime as string | undefined,
    })
  }
  return { ok: true, index: { version: 1, updatedAt: record.updatedAt as string | undefined, plugins } }
}

function scorePlugin(entry: MarketPlugin, query: string): number | null {
  const normalized = normalizeText(query)
  if (!normalized) return 100
  const candidates: { text: string; weight: number }[] = [
    { text: entry.title, weight: 100 },
    ...entry.keywords.map((keyword) => ({ text: keyword, weight: 80 })),
    { text: entry.id, weight: 70 },
    { text: entry.name, weight: 70 },
    { text: entry.description, weight: 30 },
  ]
  let best: number | null = null
  for (const candidate of candidates) {
    const direct = subsequenceScore(normalized, normalizeText(candidate.text))
    const pinyin = pinyinScore(normalized, candidate.text)
    for (const score of [
      direct === null ? null : candidate.weight + direct,
      pinyin === null ? null : candidate.weight - 15 + pinyin,
    ]) {
      if (score === null) continue
      if (best === null || score > best) best = score
    }
  }
  return best
}

export function searchMarket(
  index: MarketIndex,
  query: string,
  options: { category?: string; limit?: number } = {},
): MarketPlugin[] {
  const limit = options.limit ?? 30
  return index.plugins
    .filter((entry) => !options.category || entry.categories.includes(options.category))
    .flatMap((entry, order) => {
      const score = scorePlugin(entry, query)
      return score === null ? [] : [{ entry, score, order }]
    })
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.order - b.order))
    .slice(0, limit)
    .map((item) => item.entry)
}

export function getMarketPlugin(index: MarketIndex, id: string): MarketPlugin | null {
  return index.plugins.find((entry) => entry.id === id) ?? null
}

export type InstallAction = 'install' | 'update' | 'reinstall'

export type InstallPlan =
  | { ok: true; action: InstallAction; plugin: MarketPlugin }
  | { ok: false; error: string }

export function planMarketInstall(
  entry: MarketPlugin,
  installed: { version: string; build: number } | null | undefined,
  options: { allowDowngrade?: boolean } = {},
): InstallPlan {
  if (!isAllowedDownloadUrl(entry.downloadUrl)) return { ok: false, error: '下载地址必须是 https' }
  if (!HASH.test(entry.hash)) return { ok: false, error: '缺少合法的 sha256 hash' }
  if (!installed) return { ok: true, action: 'install', plugin: entry }
  const diff = compareVersions(entry, installed)
  if (diff === 0) return { ok: true, action: 'reinstall', plugin: entry }
  if (diff < 0 && !options.allowDowngrade) return { ok: false, error: '市场版本低于已安装版本' }
  return { ok: true, action: diff < 0 ? 'install' : 'update', plugin: entry }
}

export function marketPermissionLabels(entry: MarketPlugin): string[] {
  return [...entry.permissions]
}
