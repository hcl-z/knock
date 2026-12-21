import { exists, mkdir, readdir, unlink, writeFile } from 'fs/promises'
import { isAbsolute, join } from 'path'
import process from 'process'

export const SCAN_LIMIT = 100

export type ScannedFile = { name: string; path: string }

const excludeDirReg = /(^|[\\/])(\.[^\\/]*|node_modules)([\\/]|$)/i

export function homeDir(): string {
  const env = process.env.HOME
  if (env) return env
  const data = process.dataDir ?? ''
  const marker = '/Library/Application Support/'
  const at = data.indexOf(marker)
  return at > 0 ? data.slice(0, at) : ''
}

export function expandPath(raw: string): string {
  const trimmed = raw.trim()
  const home = homeDir()
  if (trimmed === '~') return home || trimmed
  if (trimmed.startsWith('~/')) return home ? join(home, trimmed.slice(2)) : trimmed
  if (isAbsolute(trimmed)) return trimmed
  return home ? join(home, trimmed) : trimmed
}

export function defaultOutputDir(): string {
  const data = process.dataDir
  return data ? join(data, 'tinypng') : 'tinypng'
}

export async function scanFolder(
  root: string,
  include: (name: string) => boolean,
): Promise<{ files: ScannedFile[]; overLimit: boolean }> {
  const state = { count: 0, over: false }
  async function walk(dir: string, prefix: string): Promise<ScannedFile[]> {
    if (state.over || excludeDirReg.test(dir)) return []
    let entries
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch {
      return []
    }
    state.count += entries.length
    if (state.count > SCAN_LIMIT) {
      state.over = true
      return []
    }
    const out: ScannedFile[] = []
    for (const entry of entries) {
      if (state.over) break
      const full = join(dir, entry.name)
      if (excludeDirReg.test(full)) continue
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name
      if (entry.isDirectory()) out.push(...(await walk(full, relative)))
      else if (include(entry.name)) out.push({ name: relative, path: full })
    }
    return out
  }
  const files = await walk(root, '')
  return { files, overLimit: state.over }
}

export async function ensureParent(path: string): Promise<void> {
  const slash = path.lastIndexOf('/')
  if (slash > 0) await mkdir(path.slice(0, slash), { recursive: true })
}

export async function saveFile(path: string, bytes: Uint8Array): Promise<void> {
  await ensureParent(path)
  await writeFile(path, bytes)
}

export async function pathExists(path: string): Promise<boolean> {
  try {
    return await exists(path)
  } catch {
    return false
  }
}

export async function removeFile(path: string): Promise<void> {
  try {
    await unlink(path)
  } catch {}
}
