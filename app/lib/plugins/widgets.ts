export type WidgetSize = 'small' | 'medium' | 'large'

export type WidgetDimensions = {
  width: number
  height: number
}

export const WIDGET_DIMENSIONS: Record<WidgetSize, WidgetDimensions> = {
  small: { width: 180, height: 180 },
  medium: { width: 380, height: 180 },
  large: { width: 380, height: 380 },
}

export const WIDGET_REFRESH_MIN_MS = 60_000
export const WIDGET_REFRESH_MAX_MS = 24 * 3_600_000

export function widgetDimensions(sizes: WidgetSize[]): WidgetDimensions {
  const size = sizes.find((item) => item in WIDGET_DIMENSIONS) ?? 'small'
  return WIDGET_DIMENSIONS[size]
}

export function clampWidgetRefresh(ms: number): number {
  if (!Number.isFinite(ms) || ms <= 0) return WIDGET_REFRESH_MIN_MS
  if (ms < WIDGET_REFRESH_MIN_MS) return WIDGET_REFRESH_MIN_MS
  if (ms > WIDGET_REFRESH_MAX_MS) return WIDGET_REFRESH_MAX_MS
  return ms
}

export type WidgetCacheOptions = {
  ttlMs?: number
  maxEntries?: number
  now?: () => number
}

export type WidgetCache = {
  get<T>(key: string): T | null
  set(key: string, value: unknown): void
  delete(key: string): void
  clear(): void
  size(): number
}

type CacheEntry = {
  value: unknown
  expiresAt: number
}

export function createWidgetCache(options: WidgetCacheOptions = {}): WidgetCache {
  const ttlMs = options.ttlMs ?? 5 * 60_000
  const maxEntries = options.maxEntries ?? 16
  const now = options.now ?? (() => Date.now())
  const entries = new Map<string, CacheEntry>()

  function prune() {
    const current = now()
    for (const [key, entry] of entries) {
      if (entry.expiresAt <= current) entries.delete(key)
    }
  }

  return {
    get<T>(key: string): T | null {
      const entry = entries.get(key)
      if (!entry) return null
      if (entry.expiresAt <= now()) {
        entries.delete(key)
        return null
      }
      return entry.value as T
    },
    set(key: string, value: unknown) {
      prune()
      if (entries.has(key)) entries.delete(key)
      entries.set(key, { value, expiresAt: now() + ttlMs })
      while (entries.size > maxEntries) {
        const oldest = entries.keys().next()
        if (oldest.done) break
        entries.delete(oldest.value)
      }
    },
    delete(key: string) {
      entries.delete(key)
    },
    clear() {
      entries.clear()
    },
    size() {
      prune()
      return entries.size
    },
  }
}
