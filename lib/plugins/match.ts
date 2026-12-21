import { pinyinOf } from './pinyin'

export type MatchKind = 'command' | 'plugin' | 'app'
export type MatchField = 'title' | 'keyword' | 'subtitle' | 'description' | 'pinyin'
export type MatchQuality = 'exact' | 'prefix' | 'word' | 'substring' | 'pinyin' | 'subsequence'

export type MatchEntry = {
  key: string
  kind: MatchKind
  title: string
  subtitle?: string
  description?: string
  keywords?: string[]
}

export type MatchHit = {
  key: string
  kind: MatchKind
  title: string
  score: number
  matchedBy: MatchField
  quality: MatchQuality
}

export type MatchOptions = {
  pinyin?: boolean
}

const QUALITY_SCORE: Record<MatchQuality, number> = {
  exact: 1000,
  prefix: 800,
  word: 600,
  substring: 450,
  pinyin: 300,
  subsequence: 100,
}

const FIELD_BONUS: Record<'title' | 'keyword' | 'subtitle' | 'description', number> = {
  title: 60,
  keyword: 30,
  subtitle: 20,
  description: 20,
}

const KIND_ORDER: Record<MatchKind, number> = { command: 0, plugin: 1, app: 2 }

const FORMAT_CHARS = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g
const COMBINING = /\p{M}+/gu

const foldCache = new Map<string, string>()

export function foldText(value: string): string {
  const cached = foldCache.get(value)
  if (cached !== undefined) return cached
  let result: string
  let ascii = true
  for (let index = 0; index < value.length; index += 1) {
    if (value.charCodeAt(index) > 0x7f) {
      ascii = false
      break
    }
  }
  if (ascii) result = value.toLowerCase().replace(/\s+/g, ' ').trim()
  else
    result = value
      .normalize('NFKD')
      .replace(COMBINING, '')
      .replace(FORMAT_CHARS, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim()
  if (foldCache.size < 8192) foldCache.set(value, result)
  return result
}

function isWordChar(char: string): boolean {
  return /[\p{L}\p{N}]/u.test(char)
}

function isBoundary(text: string, index: number, raw: string): boolean {
  if (index === 0) return true
  const previous = text[index - 1]
  if (!isWordChar(previous)) return true
  const current = text[index]
  if (/\d/.test(previous) !== /\d/.test(current)) return true
  if (raw.length === text.length) {
    const rawPrevious = raw[index - 1]
    const rawCurrent = raw[index]
    const camel =
      rawPrevious === rawPrevious.toLowerCase() &&
      rawPrevious !== rawPrevious.toUpperCase() &&
      rawCurrent === rawCurrent.toUpperCase() &&
      rawCurrent !== rawCurrent.toLowerCase()
    if (camel) return true
  }
  return false
}

function isSubsequence(query: string, text: string): boolean {
  let cursor = 0
  for (const character of query) {
    const index = text.indexOf(character, cursor)
    if (index < 0) return false
    cursor = index + 1
  }
  return true
}

function tierOf(query: string, text: string, raw: string): MatchQuality | null {
  if (!query || !text) return null
  if (text === query) return 'exact'
  if (text.startsWith(query)) return 'prefix'
  let index = text.indexOf(query)
  if (index >= 0) {
    let cursor = index
    while (cursor >= 0) {
      if (isBoundary(text, cursor, raw)) return 'word'
      cursor = text.indexOf(query, cursor + 1)
    }
    return 'substring'
  }
  return isSubsequence(query, text) ? 'subsequence' : null
}

function pinyinMatch(query: string, raw: string): boolean {
  if (!/^[a-z0-9]+$/.test(query)) return false
  if (!/[\u3400-\u9fff]/.test(raw)) return false
  const { full, initials } = pinyinOf(raw)
  if (full && (full.includes(query) || isSubsequence(query, full))) return true
  if (initials && (initials.includes(query) || isSubsequence(query, initials))) return true
  return false
}

function scoreField(
  entry: MatchEntry,
  field: 'title' | 'keyword' | 'subtitle' | 'description',
  raw: string,
  query: string,
  allowPinyin: boolean,
): MatchHit | null {
  const text = foldText(raw)
  if (!text) return null
  let quality = tierOf(query, text, raw)
  if (allowPinyin && (!quality || quality === 'subsequence') && pinyinMatch(query, raw)) quality = 'pinyin'
  if (!quality) return null
  let matchedBy: MatchField = field
  if (quality === 'pinyin') matchedBy = 'pinyin'
  return {
    key: entry.key,
    kind: entry.kind,
    title: entry.title,
    score: QUALITY_SCORE[quality] + FIELD_BONUS[field],
    matchedBy,
    quality,
  }
}

function compareHits(a: MatchHit, b: MatchHit): number {
  if (a.score !== b.score) return b.score - a.score
  if (KIND_ORDER[a.kind] !== KIND_ORDER[b.kind]) return KIND_ORDER[a.kind] - KIND_ORDER[b.kind]
  if (a.title.length !== b.title.length) return a.title.length - b.title.length
  if (a.title !== b.title) return a.title < b.title ? -1 : 1
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0
}

export function matchEntries(entries: MatchEntry[], query: string, options: MatchOptions = {}): MatchHit[] {
  const folded = foldText(query)
  if (!folded) return []
  const allowPinyin = options.pinyin !== false
  const hits: MatchHit[] = []
  for (const entry of entries) {
    let best: MatchHit | null = null
    const consider = (field: 'title' | 'keyword' | 'subtitle' | 'description', raw: string | undefined) => {
      if (!raw) return
      const hit = scoreField(entry, field, raw, folded, allowPinyin)
      if (hit && (!best || hit.score > best.score)) best = hit
    }
    consider('title', entry.title)
    for (const keyword of entry.keywords ?? []) consider('keyword', keyword)
    consider('subtitle', entry.subtitle)
    consider('description', entry.description)
    if (best) hits.push(best)
  }
  hits.sort(compareHits)
  return hits
}
