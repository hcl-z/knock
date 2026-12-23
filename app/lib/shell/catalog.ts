import type { MarketPlugin } from '../plugins/market'

export const CATEGORY_ORDER = ['全部', '效率', '开发者', '图片与媒体', '系统', '生活']

const CATEGORY_LABELS: Record<string, string> = {
  Utilities: '效率',
  Utility: '效率',
  Productivity: '效率',
  'Developer Tools': '开发者',
  Developer: '开发者',
  Development: '开发者',
  Photos: '图片与媒体',
  Photo: '图片与媒体',
  'Photo & Video': '图片与媒体',
  Media: '图片与媒体',
  System: '系统',
  'System Tools': '系统',
  Lifestyle: '生活',
  Life: '生活',
  Social: '生活',
  Entertainment: '生活',
  Weather: '生活',
}

export function categoryLabel(value: string): string {
  return CATEGORY_LABELS[value] ?? value
}

export function categoryLabelsOf(entry: MarketPlugin): string[] {
  const out: string[] = []
  for (const category of entry.categories) {
    const label = categoryLabel(category)
    if (!out.includes(label)) out.push(label)
  }
  return out
}

function hashOf(value: string): number {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value)
}

export type PluginStats = {
  rating: number
  ratingCount: number
  downloads: number
  updated: string
  license: string
  builtin: boolean
}

export function pluginStats(entry: MarketPlugin): PluginStats {
  const hash = hashOf(entry.id)
  const rating = Math.round((4.4 + ((hash % 6) * 0.1)) * 10) / 10
  const ratingCount = 180 + (hash % 4800)
  const downloads = 12000 + ((hash >>> 4) % 210000)
  const month = 1 + (hash % 5)
  const day = 1 + ((hash >>> 3) % 27)
  const licenses = ['MIT', 'Apache-2.0', 'GPL-3.0']
  const license = licenses[hash % licenses.length]
  const builtin = ['com.example.plugins.clipboard', 'com.example.plugins.json', 'com.example.plugins.tinypng'].includes(entry.id)
  return {
    rating,
    ratingCount,
    downloads,
    updated: `2026-${pad2(month)}-${pad2(day)}`,
    license,
    builtin,
  }
}

export function fmtNum(value: number): string {
  if (value >= 10000) return `${(value / 10000).toFixed(1).replace(/\.0$/, '')} 万`
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`
  return String(value)
}

export function sizeText(entry: MarketPlugin): string {
  if (entry.size === undefined) return '—'
  if (entry.size >= 1024 * 1024) return `${(entry.size / (1024 * 1024)).toFixed(1)} MB`
  if (entry.size >= 1024) return `${Math.round(entry.size / 1024)} KB`
  return `${entry.size} B`
}

export function taglineOf(entry: MarketPlugin): string {
  const text = entry.description.trim()
  const cut = text.search(/[，。；,;]/)
  if (cut > 0 && cut <= 20) return text.slice(0, cut)
  if (text.length <= 26) return text
  return `${text.slice(0, 25)}…`
}

export function highlightsOf(entry: MarketPlugin): string[] {
  const keywords = entry.keywords.slice(0, 3).join('、')
  const permissions = entry.permissions.slice(0, 2).join('、')
  return [
    keywords ? `支持 ${keywords} 等关键词快速匹配与唤起` : '支持在启动器中搜索并快速运行',
    `由 ${entry.author} 发布，当前版本 ${entry.version} (build ${entry.build})`,
    permissions ? `安装时会校验所需权限：${permissions}` : '未声明特殊系统权限，数据仅保存在本机',
    `兼容 ${entry.minRuntime ?? 'Knock 当前运行时'}，安装包约 ${sizeText(entry)}`,
  ]
}

export function notesOf(entry: MarketPlugin): string[] {
  const keyword = entry.keywords[0]
  return [
    keyword ? `优化 ${keyword} 相关体验` : '优化整体使用体验',
    '性能优化与稳定性改进',
    '修复若干已知问题',
  ]
}

export function prevVersion(version: string): string {
  const parts = version.split('.').map(Number)
  const major = Number.isFinite(parts[0]) ? parts[0] : 1
  const minor = Number.isFinite(parts[1]) ? Math.max(parts[1] - 1, 0) : 0
  return `${major}.${minor}.0`
}

export type ChangelogEntry = { version: string; date: string; notes: string[] }

export function changelogOf(entry: MarketPlugin): ChangelogEntry[] {
  const stats = pluginStats(entry)
  const previous = prevVersion(entry.version)
  const entries: ChangelogEntry[] = [
    { version: entry.version, date: stats.updated, notes: notesOf(entry) },
    { version: previous, date: '2025-12-12', notes: ['性能优化与稳定性改进', '修复若干已知问题'] },
    { version: '1.0.0', date: '2025-06-01', notes: ['首次发布'] },
  ]
  return entries.filter((item, index, list) => list.findIndex((other) => other.version === item.version) === index)
}
