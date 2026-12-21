export type UsageEntry = {
  count: number
  lastUsedAt: number
}

export type UsageStore = Record<string, UsageEntry>

export function parseUsage(raw: string | null): UsageStore {
  if (!raw) return {}
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return {}
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {}
  const store: UsageStore = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (typeof entry !== "object" || entry === null) continue
    const source = entry as Record<string, unknown>
    const count = typeof source.count === "number" && Number.isFinite(source.count) && source.count > 0 ? Math.floor(source.count) : 0
    const lastUsedAt = typeof source.lastUsedAt === "number" && Number.isFinite(source.lastUsedAt) && source.lastUsedAt > 0 ? source.lastUsedAt : 0
    if (count === 0 && lastUsedAt === 0) continue
    store[key] = { count, lastUsedAt }
  }
  return store
}

export function serializeUsage(store: UsageStore): string {
  return JSON.stringify(store)
}

export function recordUsage(store: UsageStore, id: string, now: number): UsageStore {
  const previous = store[id]
  return {
    ...store,
    [id]: { count: (previous?.count ?? 0) + 1, lastUsedAt: now },
  }
}

export function usageBoost(entry: UsageEntry | undefined, now: number): number {
  if (!entry) return 0
  const frequency = Math.min(entry.count, 20)
  const age = now - entry.lastUsedAt
  const recency = age >= 0 && age < 24 * 3_600_000 ? 20 : age >= 0 && age < 7 * 24 * 3_600_000 ? 8 : 0
  return frequency + recency
}
