import { nativeModule } from 'nsh'

export type FileHit = {
  name: string
  path: string
  dir: string
  isDir: boolean
  mtime: number
}

export type FilesStatus = {
  started: boolean
  state: 'indexing' | 'ready' | string
  entries: number
  refreshing: boolean
  updatedAt: number
}

type NativeFiles = {
  start(dataDir: string): string
  search(query: string, limit: number): string
  status(): string
  refresh(): string
}

let nativeFiles: NativeFiles | null = null
try {
  nativeFiles = nativeModule<{ Files: NativeFiles }>('plugins-native').Files
} catch {}

function parseStatus(raw: string): FilesStatus | null {
  try {
    const value = JSON.parse(raw) as Partial<FilesStatus>
    if (!value || typeof value !== 'object') return null
    return {
      started: value.started === true,
      state: typeof value.state === 'string' ? value.state : 'ready',
      entries: typeof value.entries === 'number' ? value.entries : 0,
      refreshing: value.refreshing === true,
      updatedAt: typeof value.updatedAt === 'number' ? value.updatedAt : 0,
    }
  } catch {
    return null
  }
}

export function filesStart(dataDir: string | null): FilesStatus | null {
  if (!nativeFiles) return null
  try {
    return parseStatus(nativeFiles.start(dataDir ?? ''))
  } catch {
    return null
  }
}

export function filesStatus(): FilesStatus | null {
  if (!nativeFiles) return null
  try {
    return parseStatus(nativeFiles.status())
  } catch {
    return null
  }
}

export function filesRefresh(): FilesStatus | null {
  if (!nativeFiles) return null
  try {
    return parseStatus(nativeFiles.refresh())
  } catch {
    return null
  }
}

export function searchFiles(query: string, limit = 60): FileHit[] {
  if (!nativeFiles) return []
  try {
    const parsed = JSON.parse(nativeFiles.search(query, limit))
    if (!Array.isArray(parsed)) return []
    const hits: FileHit[] = []
    for (const value of parsed) {
      if (!value || typeof value !== 'object') continue
      const record = value as Record<string, unknown>
      if (typeof record.path !== 'string' || typeof record.name !== 'string') continue
      hits.push({
        name: record.name,
        path: record.path,
        dir: typeof record.dir === 'string' ? record.dir : '',
        isDir: record.isDir === true,
        mtime: typeof record.mtime === 'number' ? record.mtime : 0,
      })
    }
    return hits
  } catch {
    return []
  }
}
