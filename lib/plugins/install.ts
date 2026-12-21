import { createHash } from 'crypto'
import { dirname, join } from 'path'
import { inflateRawSync } from 'zlib'
import { validatePluginManifest } from './validate'
import type { PluginManifest } from './types'

export type InstallFile = {
  path: string
  bytes: Uint8Array
}

export function textFile(path: string, text: string): InstallFile {
  return { path, bytes: new TextEncoder().encode(text) }
}

export function normalizePackagePath(raw: string): string | null {
  const replaced = raw.replace(/\\/g, '/')
  if (!replaced || replaced.startsWith('/') || /^[A-Za-z]:/.test(replaced)) return null
  const segments: string[] = []
  for (const segment of replaced.split('/')) {
    if (!segment || segment === '.') continue
    if (segment === '..' || segment.includes('\0')) return null
    segments.push(segment)
  }
  return segments.length > 0 ? segments.join('/') : null
}

const ZIP_MAX_ENTRIES = 2000
const ZIP_MAX_BYTES = 32 * 1024 * 1024

function findEndOfCentralDirectory(view: DataView, length: number): number {
  const stop = Math.max(0, length - 22 - 65535)
  for (let offset = length - 22; offset >= stop; offset--) {
    if (view.getUint32(offset, true) === 0x06054b50) return offset
  }
  return -1
}

export function readZip(bytes: Uint8Array): InstallFile[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const eocd = findEndOfCentralDirectory(view, bytes.byteLength)
  if (eocd < 0) throw new Error('不是有效的 zip 文件')
  const count = view.getUint16(eocd + 10, true)
  const directorySize = view.getUint32(eocd + 12, true)
  const directoryOffset = view.getUint32(eocd + 16, true)
  if (count > ZIP_MAX_ENTRIES) throw new Error('zip 文件条目过多')
  if (directoryOffset + directorySize > bytes.byteLength) throw new Error('zip 中央目录损坏')
  const decoder = new TextDecoder()
  const files: InstallFile[] = []
  let total = 0
  let offset = directoryOffset
  for (let index = 0; index < count; index++) {
    if (offset + 46 > bytes.byteLength || view.getUint32(offset, true) !== 0x02014b50) throw new Error('zip 中央目录损坏')
    const method = view.getUint16(offset + 10, true)
    const compressedSize = view.getUint32(offset + 20, true)
    const uncompressedSize = view.getUint32(offset + 24, true)
    const nameLength = view.getUint16(offset + 28, true)
    const extraLength = view.getUint16(offset + 30, true)
    const commentLength = view.getUint16(offset + 32, true)
    const localOffset = view.getUint32(offset + 42, true)
    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localOffset === 0xffffffff) throw new Error('不支持 ZIP64')
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength))
    offset += 46 + nameLength + extraLength + commentLength
    if (name.endsWith('/')) continue
    if (localOffset + 30 > bytes.byteLength || view.getUint32(localOffset, true) !== 0x04034b50) throw new Error('zip 本地文件头损坏')
    const localNameLength = view.getUint16(localOffset + 26, true)
    const localExtraLength = view.getUint16(localOffset + 28, true)
    const dataStart = localOffset + 30 + localNameLength + localExtraLength
    if (dataStart + compressedSize > bytes.byteLength) throw new Error('zip 文件数据损坏')
    const compressed = bytes.subarray(dataStart, dataStart + compressedSize)
    let data: Uint8Array
    if (method === 0) data = compressed.slice()
    else if (method === 8) data = inflateRawSync(compressed)
    else throw new Error(`不支持的 zip 压缩方式：${method}`)
    if (data.byteLength !== uncompressedSize) throw new Error('zip 文件大小不符')
    total += data.byteLength
    if (total > ZIP_MAX_BYTES) throw new Error('zip 解压后过大')
    files.push({ path: name, bytes: data })
  }
  return files
}

export function hashFiles(files: InstallFile[]): string {
  const hash = createHash('sha256')
  for (const file of [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    hash.update(file.path)
    hash.update('\0')
    hash.update(file.bytes)
    hash.update('\0')
  }
  return hash.digest('hex')
}

export type PackageInfo = {
  manifest: PluginManifest
  files: InstallFile[]
  hash: string
  rootDir: string | null
}

export function collectPackage(rawFiles: InstallFile[]): { ok: true; package: PackageInfo } | { ok: false; error: string } {
  const normalized: InstallFile[] = []
  const seen = new Set<string>()
  for (const file of rawFiles) {
    const path = normalizePackagePath(file.path)
    if (!path) return { ok: false, error: `非法路径：${file.path}` }
    if (seen.has(path)) return { ok: false, error: `重复文件：${path}` }
    seen.add(path)
    normalized.push({ path, bytes: file.bytes })
  }
  if (normalized.length === 0) return { ok: false, error: '包为空' }
  const topLevel = new Set(normalized.map((file) => file.path.split('/')[0]))
  let rootDir: string | null = null
  if (normalized.every((file) => file.path.includes('/')) && topLevel.size === 1) {
    const candidate = [...topLevel][0]
    if (normalized.some((file) => file.path === `${candidate}/plugin.json`)) rootDir = candidate
  }
  const strip = (path: string) => (rootDir ? path.slice(rootDir.length + 1) : path)
  const files = normalized.map((file) => ({ path: strip(file.path), bytes: file.bytes }))
  const manifestFile = files.find((file) => file.path === 'plugin.json')
  if (!manifestFile) return { ok: false, error: '缺少 plugin.json' }
  let parsed: unknown
  try {
    parsed = JSON.parse(new TextDecoder().decode(manifestFile.bytes))
  } catch {
    return { ok: false, error: 'plugin.json 不是合法 JSON' }
  }
  const validation = validatePluginManifest(parsed)
  if (!validation.manifest) {
    const first = validation.issues.find((item) => item.level === 'error')
    return { ok: false, error: `plugin.json 校验失败：${first?.path ?? ''} ${first?.message ?? ''}`.trim() }
  }
  return { ok: true, package: { manifest: validation.manifest, files, hash: hashFiles(files), rootDir } }
}

export type InstallFs = {
  exists(path: string): Promise<boolean>
  mkdir(path: string): Promise<void>
  writeFile(path: string, data: Uint8Array): Promise<void>
  rename(from: string, to: string): Promise<void>
  unlink(path: string): Promise<void>
  rmdir(path: string): Promise<void>
  readdir(path: string): Promise<string[]>
}

async function removeTree(fs: InstallFs, path: string): Promise<void> {
  let names: string[]
  try {
    names = await fs.readdir(path)
  } catch {
    try {
      await fs.unlink(path)
    } catch {}
    return
  }
  for (const name of names) await removeTree(fs, join(path, name))
  try {
    await fs.rmdir(path)
  } catch {}
}

export type InstallOptions = {
  root: string
  fs: InstallFs
  expectedHash?: string
  now?: () => number
  nonce?: string
}

export type InstallResult =
  | { ok: true; id: string; version: string; build: number; hash: string; dir: string; files: number }
  | { ok: false; error: string }

let installSeq = 0

export async function installPackage(rawFiles: InstallFile[], options: InstallOptions): Promise<InstallResult> {
  const collected = collectPackage(rawFiles)
  if (!collected.ok) return { ok: false, error: collected.error }
  const { manifest, files, hash } = collected.package
  if (options.expectedHash && options.expectedHash.toLowerCase() !== hash.toLowerCase()) {
    return { ok: false, error: '包 hash 与预期不符' }
  }
  const stamp = `${(options.now ?? (() => Date.now()))()}-${options.nonce ?? ++installSeq}`
  const staging = join(options.root, `.staging-${manifest.id}-${stamp}`)
  const backup = join(options.root, `.backup-${manifest.id}-${stamp}`)
  const target = join(options.root, manifest.id)
  let movedBackup = false
  try {
    await options.fs.mkdir(staging)
    for (const file of files) {
      const destination = join(staging, file.path)
      if (dirname(file.path) !== '.') await options.fs.mkdir(dirname(destination))
      await options.fs.writeFile(destination, file.bytes)
    }
    if (await options.fs.exists(target)) {
      await options.fs.rename(target, backup)
      movedBackup = true
    }
    try {
      await options.fs.rename(staging, target)
    } catch (error) {
      if (movedBackup && !(await options.fs.exists(target))) await options.fs.rename(backup, target)
      throw error
    }
    if (movedBackup) await removeTree(options.fs, backup)
    return {
      ok: true,
      id: manifest.id,
      version: manifest.version,
      build: manifest.build,
      hash,
      dir: target,
      files: files.length,
    }
  } catch (error) {
    await removeTree(options.fs, staging)
    if (movedBackup && !(await options.fs.exists(target))) {
      try {
        await options.fs.rename(backup, target)
      } catch {}
    }
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}
