import { Storage } from 'nsh'
import { mkdir, readFile, rename, unlink, writeFile } from 'fs/promises'
import { join } from 'path'
import process from 'process'
import { environment } from './context'
import { callHost, ok, thrownError, toPluginError, type PluginResult } from './protocol'

const encoder = new TextEncoder()

function byteLength(value: string): number {
  return encoder.encode(value).length
}

function safeName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64) || 'default'
}

function hashKey(key: string): string {
  let hash = 5381
  for (let index = 0; index < key.length; index += 1) {
    hash = ((hash << 5) + hash + key.charCodeAt(index)) >>> 0
  }
  return `${hash.toString(16).padStart(8, '0')}${key.length.toString(16)}`
}

async function ensureDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true }).catch(() => {})
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    const raw = await readFile(file, 'utf8')
    const text = typeof raw === 'string' ? raw : String(raw)
    return JSON.parse(text) as T
  } catch {
    return fallback
  }
}

async function writeJsonAtomic(file: string, value: unknown): Promise<void> {
  const text = JSON.stringify(value)
  const temp = `${file}.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.tmp`
  await writeFile(temp, text)
  await rename(temp, file)
}

type StorageListener = (key: string | null) => void
const storageListeners = new Set<StorageListener>()
let storageBridgeReady = false

function notifyStorage(key: string | null) {
  for (const listener of [...storageListeners]) {
    try {
      listener(key)
    } catch {}
  }
}

function ensureStorageBridge() {
  if (storageBridgeReady) return
  storageBridgeReady = true
  try {
    Storage.on('change', (change) => {
      notifyStorage(change.key ?? null)
    })
  } catch {}
}

export const storage = {
  async getItem<T = unknown>(key: string): Promise<T | null> {
    try {
      if (typeof key !== 'string' || !key) throw thrownError({ code: 'invalid-arguments', message: 'key 不能为空' })
      const raw = await Storage.getItem(key)
      if (raw === null) return null
      try {
        return JSON.parse(raw) as T
      } catch {
        return null
      }
    } catch (error) {
      throw thrownError(error)
    }
  },
  async setItem(key: string, value: unknown): Promise<void> {
    try {
      if (typeof key !== 'string' || !key) throw thrownError({ code: 'invalid-arguments', message: 'key 不能为空' })
      if (value === undefined || value === null) {
        throw thrownError({ code: 'invalid-arguments', message: '值不能是 undefined 或 null' })
      }
      const text = JSON.stringify(value)
      if (typeof text !== 'string') throw thrownError({ code: 'invalid-arguments', message: '值必须可以 JSON 序列化' })
      await Storage.setItem(key, text)
      notifyStorage(key)
    } catch (error) {
      throw thrownError(error)
    }
  },
  async has(key: string): Promise<boolean> {
    try {
      return (await Storage.getItem(key)) !== null
    } catch (error) {
      throw thrownError(error)
    }
  },
  async keys(): Promise<string[]> {
    try {
      return await Storage.keys()
    } catch (error) {
      throw thrownError(error)
    }
  },
  async removeItem(key: string): Promise<void> {
    try {
      await Storage.removeItem(key)
      notifyStorage(key)
    } catch (error) {
      throw thrownError(error)
    }
  },
  async allItems<T = unknown>(): Promise<Record<string, T>> {
    try {
      const keys = await Storage.keys()
      const out: Record<string, T> = {}
      for (const key of keys) {
        const value = await storage.getItem<T>(key)
        if (value !== null) out[key] = value
      }
      return out
    } catch (error) {
      throw thrownError(error)
    }
  },
  async clear(): Promise<void> {
    try {
      await Storage.clear()
      notifyStorage(null)
    } catch (error) {
      throw thrownError(error)
    }
  },
  subscribe(listener: StorageListener): () => void {
    ensureStorageBridge()
    storageListeners.add(listener)
    return () => {
      storageListeners.delete(listener)
    }
  },
}

type CacheEntry = {
  file: string
  size: number
  atime: number
  expiresAt: number | null
}

type CacheIndex = {
  entries: Record<string, CacheEntry>
}

export type PluginCacheOptions = {
  namespace?: string
  capacity?: number
  ttl?: number
}

export type CacheListener = (key: string | null) => void

const cacheListeners = new Map<string, Set<CacheListener>>()

function notifyCache(namespace: string, key: string | null) {
  const listeners = cacheListeners.get(namespace)
  if (!listeners) return
  for (const listener of listeners) {
    try {
      listener(key)
    } catch {}
  }
}

export class PluginCache {
  readonly namespace: string
  readonly capacity: number
  readonly ttl: number | null
  private readonly dir: string
  private readonly indexFile: string
  private lastTouchSave = 0

  constructor(options: PluginCacheOptions = {}) {
    this.namespace = options.namespace ?? 'default'
    this.capacity = options.capacity ?? 10 * 1024 * 1024
    this.ttl = options.ttl ?? null
    if (!paths.cacheDir) throw thrownError({ code: 'unsupported', message: '当前环境没有缓存目录' })
    this.dir = join(paths.cacheDir, 'knock-cache', safeName(this.namespace))
    this.indexFile = join(this.dir, 'index.json')
  }

  private async load(): Promise<CacheIndex> {
    const index = await readJson<CacheIndex>(this.indexFile, { entries: {} })
    if (!index || typeof index !== 'object' || typeof index.entries !== 'object' || index.entries === null) {
      return { entries: {} }
    }
    return index
  }

  private async save(index: CacheIndex): Promise<void> {
    await ensureDir(this.dir)
    await writeJsonAtomic(this.indexFile, index)
  }

  private async drop(index: CacheIndex, key: string, persist = true): Promise<void> {
    const entry = index.entries[key]
    if (!entry) return
    delete index.entries[key]
    await unlink(join(this.dir, entry.file)).catch(() => {})
    if (persist) await this.save(index)
  }

  private prune(index: CacheIndex, now: number): boolean {
    let changed = false
    for (const [key, entry] of Object.entries(index.entries)) {
      if (entry.expiresAt !== null && entry.expiresAt <= now) {
        delete index.entries[key]
        void unlink(join(this.dir, entry.file)).catch(() => {})
        changed = true
      }
    }
    return changed
  }

  async get(key: string): Promise<string | null> {
    try {
      const index = await this.load()
      const now = Date.now()
      const entry = index.entries[key]
      if (!entry) {
        if (this.prune(index, now)) await this.save(index)
        return null
      }
      if (entry.expiresAt !== null && entry.expiresAt <= now) {
        await this.drop(index, key)
        return null
      }
      const raw = await readFile(join(this.dir, entry.file), 'utf8').catch(() => null)
      if (raw === null) {
        await this.drop(index, key)
        return null
      }
      entry.atime = now
      if (now - this.lastTouchSave > 30_000) {
        this.lastTouchSave = now
        await this.save(index)
      }
      return typeof raw === 'string' ? raw : String(raw)
    } catch (error) {
      throw thrownError(error)
    }
  }

  async has(key: string): Promise<boolean> {
    const value = await this.get(key)
    return value !== null
  }

  async set(key: string, value: string): Promise<void> {
    try {
      if (typeof key !== 'string' || !key) throw thrownError({ code: 'invalid-arguments', message: 'key 不能为空' })
      if (typeof value !== 'string') throw thrownError({ code: 'invalid-arguments', message: '缓存值必须是字符串' })
      await ensureDir(this.dir)
      const index = await this.load()
      const now = Date.now()
      this.prune(index, now)
      const file = `${hashKey(key)}.dat`
      await writeFile(join(this.dir, file), value)
      index.entries[key] = {
        file,
        size: byteLength(value),
        atime: now,
        expiresAt: this.ttl !== null ? now + this.ttl : null,
      }
      let total = 0
      for (const entry of Object.values(index.entries)) total += entry.size
      while (total > this.capacity && Object.keys(index.entries).length > 0) {
        let oldestKey: string | null = null
        let oldestAt = Number.POSITIVE_INFINITY
        for (const [candidate, entry] of Object.entries(index.entries)) {
          if (candidate === key && Object.keys(index.entries).length > 1) continue
          if (entry.atime < oldestAt) {
            oldestAt = entry.atime
            oldestKey = candidate
          }
        }
        if (!oldestKey) break
        total -= index.entries[oldestKey].size
        await this.drop(index, oldestKey, false)
      }
      await this.save(index)
      notifyCache(this.namespace, key)
    } catch (error) {
      throw thrownError(error)
    }
  }

  async remove(key: string): Promise<void> {
    try {
      const index = await this.load()
      await this.drop(index, key)
      notifyCache(this.namespace, key)
    } catch (error) {
      throw thrownError(error)
    }
  }

  async clear(): Promise<void> {
    try {
      const index = await this.load()
      for (const key of Object.keys(index.entries)) await this.drop(index, key, false)
      await this.save(index)
      notifyCache(this.namespace, null)
    } catch (error) {
      throw thrownError(error)
    }
  }

  subscribe(listener: CacheListener): () => void {
    const listeners = cacheListeners.get(this.namespace) ?? new Set<CacheListener>()
    listeners.add(listener)
    cacheListeners.set(this.namespace, listeners)
    return () => {
      listeners.delete(listener)
    }
  }
}

export type PluginDocument = {
  _id: string
  _rev?: string
  [key: string]: unknown
}

type AttachmentMeta = {
  mime: string
  file: string
  size: number
}

type DatabaseFile<T> = {
  docs: Record<string, T & { _id: string; _rev: string }>
  attachments: Record<string, AttachmentMeta>
}

const MAX_DOC_BYTES = 1024 * 1024
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024

export type PluginDatabaseOptions = {
  name: string
}

export type AttachmentData = Uint8Array | string

export class PluginDatabase<T extends PluginDocument = PluginDocument> {
  readonly name: string
  private readonly file: string
  private readonly attachmentDir: string

  constructor(options: PluginDatabaseOptions) {
    this.name = safeName(options.name)
    if (!paths.dataDir) throw thrownError({ code: 'unsupported', message: '当前环境没有数据目录' })
    const root = join(paths.dataDir, 'knock-db')
    this.file = join(root, `${this.name}.json`)
    this.attachmentDir = join(root, 'attachments', this.name)
  }

  private async load(): Promise<DatabaseFile<T>> {
    const data = await readJson<DatabaseFile<T>>(this.file, { docs: {}, attachments: {} })
    if (!data || typeof data !== 'object' || typeof data.docs !== 'object' || data.docs === null) {
      return { docs: {}, attachments: {} }
    }
    if (typeof data.attachments !== 'object' || data.attachments === null) data.attachments = {}
    return data
  }

  private async save(data: DatabaseFile<T>): Promise<void> {
    await ensureDir(join(paths.dataDir, 'knock-db'))
    await writeJsonAtomic(this.file, data)
  }

  private nextRev(previous: string | undefined): string {
    const prefix = previous ? Number(previous.split('-')[0]) || 1 : 0
    return `${prefix + 1}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
  }

  async get(id: string): Promise<T | null> {
    try {
      const data = await this.load()
      return (data.docs[id] as T | undefined) ?? null
    } catch (error) {
      throw thrownError(error)
    }
  }

  async allDocs(): Promise<T[]> {
    try {
      const data = await this.load()
      return Object.values(data.docs).sort((a, b) => (a._id < b._id ? -1 : a._id > b._id ? 1 : 0)) as T[]
    } catch (error) {
      throw thrownError(error)
    }
  }

  async put(doc: T): Promise<T> {
    try {
      if (!doc || typeof doc !== 'object') throw thrownError({ code: 'invalid-arguments', message: '文档必须是对象' })
      const id = typeof doc._id === 'string' ? doc._id : ''
      if (!id) throw thrownError({ code: 'invalid-arguments', message: '文档需要 _id' })
      const data = await this.load()
      const existing = data.docs[id]
      if (existing && doc._rev !== existing._rev) {
        throw thrownError({ code: 'conflict', message: `文档 ${id} 的 _rev 不一致` })
      }
      const saved = { ...doc, _id: id, _rev: this.nextRev(existing?._rev) } as T
      if (byteLength(JSON.stringify(saved)) > MAX_DOC_BYTES) {
        throw thrownError({ code: 'invalid-arguments', message: '单文档不能超过 1MB' })
      }
      data.docs[id] = saved as T & { _id: string; _rev: string }
      await this.save(data)
      return saved
    } catch (error) {
      throw thrownError(error)
    }
  }

  async remove(id: string): Promise<void> {
    try {
      const data = await this.load()
      delete data.docs[id]
      for (const [key, meta] of Object.entries(data.attachments)) {
        if (!key.startsWith(`${id}\u0000`)) continue
        delete data.attachments[key]
        await unlink(join(this.attachmentDir, meta.file)).catch(() => {})
      }
      await this.save(data)
    } catch (error) {
      throw thrownError(error)
    }
  }

  async bulkDocs(docs: T[]): Promise<PluginResult<T>[]> {
    const results: PluginResult<T>[] = []
    for (const doc of docs) {
      try {
        results.push(ok(await this.put(doc)))
      } catch (error) {
        results.push({ ok: false, error: toPluginError(error) })
      }
    }
    return results
  }

  async putAttachment(id: string, name: string, mime: string, data: AttachmentData): Promise<void> {
    try {
      const bytes = typeof data === 'string' ? encoder.encode(data) : data
      if (bytes.length > MAX_ATTACHMENT_BYTES) throw thrownError({ code: 'invalid-arguments', message: '单个附件不能超过 10MB' })
      if (!name || /[\\/]/.test(name)) throw thrownError({ code: 'invalid-arguments', message: '附件名不合法' })
      const store = await this.load()
      if (!store.docs[id]) throw thrownError({ code: 'not-found', message: `文档 ${id} 不存在` })
      const key = `${id}\u0000${name}`
      if (store.attachments[key]) throw thrownError({ code: 'conflict', message: `附件 ${name} 已存在` })
      await ensureDir(this.attachmentDir)
      const file = `${hashKey(`${id}\u0000${name}`)}.bin`
      await writeFile(join(this.attachmentDir, file), bytes)
      store.attachments[key] = { mime, file, size: bytes.length }
      await this.save(store)
    } catch (error) {
      throw thrownError(error)
    }
  }

  async getAttachment(id: string, name: string): Promise<{ mime: string; bytes: Uint8Array } | null> {
    try {
      const store = await this.load()
      const meta = store.attachments[`${id}\u0000${name}`]
      if (!meta) return null
      const raw = await readFile(join(this.attachmentDir, meta.file)).catch(() => null)
      if (raw === null) return null
      const bytes = typeof raw === 'string' ? encoder.encode(raw) : (raw as Uint8Array)
      return { mime: meta.mime, bytes }
    } catch (error) {
      throw thrownError(error)
    }
  }
}

export const secureStorage = {
  async get(key: string): Promise<string | null> {
    const result = await callHost<{ value?: string | null }>('secureStorage.get', { key })
    return result?.value ?? null
  },
  async set(key: string, value: string): Promise<void> {
    await callHost('secureStorage.set', { key, value })
  },
  async delete(key: string): Promise<void> {
    await callHost('secureStorage.delete', { key })
  },
}

const homeDir = environment.homeDir
const platform = environment.platform
const tempDir =
  process.env.TMPDIR ?? process.env.TEMP ?? process.env.TMP ?? (platform === 'windows' ? 'C:\\Temp' : '/tmp')

export const paths = {
  dataDir: process.dataDir ?? environment.dataDir,
  cacheDir: process.cacheDir ?? environment.cacheDir,
  homeDir,
  desktop: join(homeDir, 'Desktop'),
  documents: join(homeDir, 'Documents'),
  downloads: join(homeDir, 'Downloads'),
  temp: tempDir,
} as const
