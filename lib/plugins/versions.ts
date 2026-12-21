import { dirname, join } from 'path'
import { collectPackage, type InstallFile, type InstallFs } from './install'

export type VersionRecord = {
  id: string
  version: string
  build: number
  dir: string
  hash: string
  installedAt: number
  previous?: VersionRecord
}

export type VersionFs = InstallFs & {
  readFile(path: string): Promise<Uint8Array>
}

function safeRelativeDir(dir: string): boolean {
  if (!dir || dir.startsWith('/') || dir.includes('\\') || dir.includes('\0')) return false
  return dir.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..')
}

export function parseCurrent(raw: string | null): VersionRecord | null {
  if (!raw) return null
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  if (typeof record.id !== 'string' || !record.id) return null
  if (typeof record.version !== 'string' || !record.version) return null
  if (!Number.isInteger(record.build) || Number(record.build) < 1) return null
  if (typeof record.dir !== 'string' || !safeRelativeDir(record.dir)) return null
  if (typeof record.hash !== 'string' || !record.hash) return null
  if (typeof record.installedAt !== 'number' || !Number.isFinite(record.installedAt)) return null
  const previous = typeof record.previous === 'object' && record.previous !== null ? parseCurrent(JSON.stringify(record.previous)) : undefined
  return {
    id: record.id,
    version: record.version,
    build: Number(record.build),
    dir: record.dir,
    hash: record.hash,
    installedAt: record.installedAt,
    ...(previous ? { previous } : {}),
  }
}

export function serializeCurrent(record: VersionRecord): string {
  return JSON.stringify(record)
}

function comparePart(a: number, b: number): number {
  return a === b ? 0 : a < b ? -1 : 1
}

export function compareVersions(a: { version: string; build: number }, b: { version: string; build: number }): number {
  const parse = (version: string) => {
    const [core, prerelease] = version.split('-', 2)
    const numbers = core.split('.').map((part) => Number(part) || 0)
    return { numbers, prerelease: prerelease ?? '' }
  }
  const left = parse(a.version)
  const right = parse(b.version)
  for (let index = 0; index < 3; index++) {
    const diff = comparePart(left.numbers[index] ?? 0, right.numbers[index] ?? 0)
    if (diff !== 0) return diff
  }
  if (left.prerelease !== right.prerelease) {
    if (!left.prerelease) return 1
    if (!right.prerelease) return -1
    return left.prerelease < right.prerelease ? -1 : 1
  }
  return comparePart(a.build, b.build)
}

export function versionDirName(version: string, build: number): string {
  return `${version}+${build}`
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

async function writeCurrent(fs: VersionFs, pluginRoot: string, record: VersionRecord): Promise<void> {
  const temp = join(pluginRoot, '.current.tmp')
  const target = join(pluginRoot, 'current.json')
  await fs.writeFile(temp, new TextEncoder().encode(serializeCurrent(record)))
  await fs.rename(temp, target)
}

export type VersionInstallOptions = {
  root: string
  fs: VersionFs
  expectedHash?: string
  allowDowngrade?: boolean
  maxVersions?: number
  now?: () => number
  nonce?: string
}

export type VersionInstallResult =
  | { ok: true; record: VersionRecord; files: number }
  | { ok: false; error: string }

let versionSeq = 0

export async function installVersion(rawFiles: InstallFile[], options: VersionInstallOptions): Promise<VersionInstallResult> {
  const collected = collectPackage(rawFiles)
  if (!collected.ok) return { ok: false, error: collected.error }
  const { manifest, files, hash } = collected.package
  if (options.expectedHash && options.expectedHash.toLowerCase() !== hash.toLowerCase()) {
    return { ok: false, error: '包 hash 与预期不符' }
  }
  const pluginRoot = join(options.root, manifest.id)
  const currentPath = join(pluginRoot, 'current.json')
  let existing: VersionRecord | null = null
  if (await options.fs.exists(currentPath)) {
    const raw = new TextDecoder().decode(await options.fs.readFile(currentPath))
    existing = parseCurrent(raw)
  }
  if (existing) {
    const diff = compareVersions({ version: manifest.version, build: manifest.build }, existing)
    if (diff < 0 && !options.allowDowngrade) return { ok: false, error: `不能降级：当前 ${existing.version}+${existing.build}` }
    if (diff === 0) return { ok: false, error: '版本未提升' }
  }
  const stamp = `${(options.now ?? (() => Date.now()))()}-${options.nonce ?? ++versionSeq}`
  const relativeDir = `versions/${versionDirName(manifest.version, manifest.build)}`
  const versionTarget = join(pluginRoot, relativeDir)
  const staging = join(pluginRoot, `.staging-${stamp}`)
  try {
    await options.fs.mkdir(staging)
    for (const file of files) {
      const destination = join(staging, file.path)
      if (dirname(file.path) !== '.') await options.fs.mkdir(dirname(destination))
      await options.fs.writeFile(destination, file.bytes)
    }
    await options.fs.mkdir(dirname(versionTarget))
    if (await options.fs.exists(versionTarget)) await removeTree(options.fs, versionTarget)
    await options.fs.rename(staging, versionTarget)
    const record: VersionRecord = {
      id: manifest.id,
      version: manifest.version,
      build: manifest.build,
      dir: relativeDir,
      hash,
      installedAt: (options.now ?? (() => Date.now()))(),
      ...(existing ? { previous: existing } : {}),
    }
    await writeCurrent(options.fs, pluginRoot, record)
    await pruneVersions(options.fs, pluginRoot, record, options.maxVersions ?? 3)
    return { ok: true, record, files: files.length }
  } catch (error) {
    await removeTree(options.fs, staging)
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

async function pruneVersions(fs: VersionFs, pluginRoot: string, current: VersionRecord, maxVersions: number): Promise<void> {
  const keep = new Set<string>()
  let cursor: VersionRecord | undefined = current
  while (cursor && keep.size < maxVersions) {
    keep.add(cursor.dir)
    cursor = cursor.previous
  }
  let names: string[] = []
  try {
    names = await fs.readdir(join(pluginRoot, 'versions'))
  } catch {
    return
  }
  for (const name of names) {
    const relative = `versions/${name}`
    if (!keep.has(relative)) await removeTree(fs, join(pluginRoot, relative))
  }
}

export async function rollbackVersion(id: string, options: { root: string; fs: VersionFs }): Promise<VersionInstallResult> {
  const pluginRoot = join(options.root, id)
  const currentPath = join(pluginRoot, 'current.json')
  if (!(await options.fs.exists(currentPath))) return { ok: false, error: '没有已安装的版本' }
  const raw = new TextDecoder().decode(await options.fs.readFile(currentPath))
  const current = parseCurrent(raw)
  if (!current) return { ok: false, error: 'current.json 损坏' }
  if (!current.previous) return { ok: false, error: '没有可回滚的上一版本' }
  if (!(await options.fs.exists(join(pluginRoot, current.previous.dir)))) return { ok: false, error: '上一版本文件不存在' }
  await writeCurrent(options.fs, pluginRoot, current.previous)
  return { ok: true, record: current.previous, files: 0 }
}
