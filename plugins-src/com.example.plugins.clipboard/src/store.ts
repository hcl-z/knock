import { Storage } from 'nsh'

export type ClipItem = {
  id: string
  kind: 'text' | 'image'
  text?: string
  image?: string
  createdAt: number
  pinned?: boolean
}

export const HISTORY_KEY = 'clipboard-history'
export const MAX_ITEMS = 60
export const MAX_TEXT_CHARS = 50000
export const MAX_IMAGE_CHARS = 1800000
export const STORAGE_BUDGET = 3500000

export function newClipId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function sortHistory(items: ClipItem[]): ClipItem[] {
  return [...items].sort(
    (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.createdAt - a.createdAt,
  )
}

export async function loadHistory(): Promise<ClipItem[]> {
  try {
    const raw = await Storage.getItem(HISTORY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const out: ClipItem[] = []
    for (const value of parsed) {
      if (!value || typeof value !== 'object') continue
      const record = value as Record<string, unknown>
      if (typeof record.id !== 'string' || typeof record.createdAt !== 'number') continue
      if (record.kind === 'text' && typeof record.text === 'string') {
        out.push({ id: record.id, kind: 'text', text: record.text, createdAt: record.createdAt, pinned: record.pinned === true })
      } else if (record.kind === 'image' && typeof record.image === 'string') {
        out.push({ id: record.id, kind: 'image', image: record.image, createdAt: record.createdAt, pinned: record.pinned === true })
      }
    }
    return out
  } catch {
    return []
  }
}

export async function saveHistory(items: ClipItem[]): Promise<ClipItem[]> {
  let list = sortHistory(items).slice(0, MAX_ITEMS)
  while (list.length > 0 && JSON.stringify(list).length > STORAGE_BUDGET) {
    let drop = -1
    for (let i = list.length - 1; i >= 0; i--) {
      if (!list[i].pinned) {
        drop = i
        break
      }
    }
    if (drop < 0) break
    list = list.filter((_, index) => index !== drop)
  }
  try {
    await Storage.setItem(HISTORY_KEY, JSON.stringify(list))
  } catch {}
  return list
}
