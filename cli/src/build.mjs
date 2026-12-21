import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { createZip, hashFiles } from './zip.mjs'

function collectFiles(root, base = root, out = []) {
  if (!existsSync(root)) return out
  for (const name of readdirSync(root).sort()) {
    const full = join(root, name)
    const info = statSync(full)
    if (info.isDirectory()) collectFiles(full, base, out)
    else out.push({ path: relative(base, full).split('\\').join('/'), bytes: new Uint8Array(readFileSync(full)) })
  }
  return out
}

export function readManifest(pluginDir) {
  const manifestPath = join(pluginDir, 'plugin.json')
  if (!existsSync(manifestPath)) throw new Error(`找不到 ${manifestPath}`)
  const manifestText = readFileSync(manifestPath, 'utf8')
  let manifest
  try {
    manifest = JSON.parse(manifestText)
  } catch (error) {
    throw new Error(`plugin.json 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`)
  }
  return { manifest, manifestText }
}

export function entryList(manifest) {
  const entries = []
  for (const command of manifest.commands ?? []) {
    entries.push({ key: command.name, devKey: command.name, bundle: `${command.name}.js`, entry: command.entry })
  }
  for (const widget of manifest.widgets ?? []) {
    entries.push({
      key: `widget-${widget.name}`,
      devKey: `widget:${widget.name}`,
      bundle: `widget-${widget.name}.js`,
      entry: widget.entry,
    })
  }
  if (manifest.resources?.entry) {
    entries.push({ key: 'resources', devKey: 'resources', bundle: 'resources.js', entry: manifest.resources.entry })
  }
  return entries
}

function ensureNsh() {
  const result = spawnSync('nsh', ['--version'], { encoding: 'utf8' })
  if (result.error) throw new Error('找不到 nsh，请先安装 NSH CLI 并确保 nsh 在 PATH 中')
  if (result.status !== 0) throw new Error(`nsh --version 失败：${result.stderr || result.stdout}`)
}

export function buildPlugin(pluginDir, options = {}) {
  const root = resolve(pluginDir)
  const { manifest, manifestText } = readManifest(root)
  const entries = entryList(manifest)
  ensureNsh()
  const workDir = mkdtempSync(join(tmpdir(), 'knock-build-'))
  const files = [{ path: 'plugin.json', bytes: new TextEncoder().encode(manifestText) }]
  const bundles = {}
  const bundleFiles = {}
  const assetDirs = {}
  const keepAssets = options.keepAssets === true
  try {
    for (const entry of entries) {
      const entryPath = resolve(root, entry.entry)
      if (!existsSync(entryPath)) throw new Error(`入口文件不存在：${entry.entry}`)
      const outDir = join(workDir, 'out', entry.key)
      mkdirSync(outDir, { recursive: true })
      mkdirSync(dirname(outDir), { recursive: true })
      const result = spawnSync('nsh', ['build', entryPath, '-o', outDir], {
        cwd: root,
        encoding: 'utf8',
        stdio: options.quiet ? 'pipe' : ['ignore', 'pipe', 'pipe'],
      })
      if (result.error) throw new Error(`无法运行 nsh：${result.error.message}`)
      if (result.status !== 0) {
        const message = [result.stdout, result.stderr].filter(Boolean).join('\n').trim()
        throw new Error(message || `nsh build ${entry.entry} 失败`)
      }
      const bundlePath = join(outDir, 'bundle.js')
      if (!existsSync(bundlePath)) throw new Error(`nsh build 没有产出 bundle.js：${entry.entry}`)
      const bundle = new Uint8Array(readFileSync(bundlePath))
      const text = new TextDecoder().decode(bundle)
      bundles[entry.devKey] = text
      bundleFiles[`bundles/${entry.bundle}`] = text
      files.push({ path: `bundles/${entry.bundle}`, bytes: bundle })
      const assetsDir = join(outDir, 'assets')
      if (existsSync(assetsDir)) {
        assetDirs[entry.key] = assetsDir
        for (const asset of collectFiles(assetsDir)) {
          files.push({ path: `assets/${entry.key}/${asset.path}`, bytes: asset.bytes })
        }
      }
    }
    const zip = createZip(files)
    const hash = hashFiles(files)
    return {
      manifest,
      manifestText,
      files,
      bundles,
      bundleFiles,
      assetDirs,
      zip,
      hash,
      workDir,
      cleanup() {
        if (!keepAssets) rmSync(workDir, { recursive: true, force: true })
      },
    }
  } catch (error) {
    rmSync(workDir, { recursive: true, force: true })
    throw error
  }
}

export function buildToDisk(pluginDir, options = {}) {
  const result = buildPlugin(pluginDir, { quiet: true })
  try {
    const outDir = resolve(pluginDir, options.outDir ?? 'dist')
    mkdirSync(outDir, { recursive: true })
    const zipPath = join(outDir, `${result.manifest.id}.zip`)
    writeFileSync(zipPath, result.zip)
    return { zipPath, size: result.zip.length, hash: result.hash, manifest: result.manifest }
  } finally {
    result.cleanup()
  }
}
