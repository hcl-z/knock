import { readFile, readdir, stat } from 'fs/promises'
import { join } from 'path'
import { discoverManifest, recordsFromPackages, type DiscoveryIssue, type PluginPackage } from './discover'
import type { PluginRecord } from './types'
import { parseCurrent } from './versions'

export type LoadedPlugin = {
  package: PluginPackage
  dir: string
  bundles: Record<string, string>
}

export type PluginLoadResult = {
  plugins: LoadedPlugin[]
  records: PluginRecord[]
  issues: DiscoveryIssue[]
}

const MANIFEST = 'plugin.json'

export async function loadPluginDir(dir: string, options: { source?: PluginRecord['source']; builtin?: boolean; installedAt?: number } = {}): Promise<{ loaded: LoadedPlugin | null; issues: DiscoveryIssue[] }> {
  let packageDir = dir
  try {
    const pointerRaw = await readFile(join(dir, 'current.json'), 'utf8')
    const pointer = parseCurrent(typeof pointerRaw === 'string' ? pointerRaw : null)
    if (pointer) packageDir = join(dir, pointer.dir)
  } catch {}
  const manifestPath = join(packageDir, MANIFEST)
  let text: string
  try {
    text = await readFile(manifestPath, 'utf8')
  } catch (error) {
    return { loaded: null, issues: [{ path: manifestPath, message: `读取 plugin.json 失败：${String(error)}` }] }
  }
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (error) {
    return { loaded: null, issues: [{ path: manifestPath, message: `plugin.json 不是合法 JSON：${String(error)}` }] }
  }
  const discovered = discoverManifest(value, {
    manifestPath,
    source: options.source ?? 'local',
    builtin: options.builtin ?? false,
    installedAt: options.installedAt ?? Date.now(),
  })
  if (!discovered.plugin) return { loaded: null, issues: discovered.issues }
  const manifest = discovered.plugin.manifest
  const bundles: Record<string, string> = {}
  for (const command of manifest.commands) {
    const bundlePath = join(packageDir, 'bundles', `${command.name}.js`)
    try {
      bundles[command.name] = await readFile(bundlePath, 'utf8')
    } catch {
      return {
        loaded: null,
        issues: [{ path: bundlePath, pluginId: manifest.id, message: `缺少命令 ${command.name} 的 bundle.js` }],
      }
    }
  }
  for (const widget of manifest.widgets ?? []) {
    const bundlePath = join(packageDir, 'bundles', `widget-${widget.name}.js`)
    try {
      bundles[`widget:${widget.name}`] = await readFile(bundlePath, 'utf8')
    } catch {}
  }
  if (manifest.resources) {
    try {
      bundles.resources = await readFile(join(packageDir, 'bundles', 'resources.js'), 'utf8')
    } catch {}
  }
  return { loaded: { package: discovered.plugin, dir, bundles }, issues: [] }
}

export async function scanPlugins(root: string | null, options: { builtin?: LoadedPlugin[] } = {}): Promise<PluginLoadResult> {
  const plugins: LoadedPlugin[] = []
  const issues: DiscoveryIssue[] = []
  const seen = new Set<string>()
  for (const item of options.builtin ?? []) {
    if (seen.has(item.package.manifest.id)) continue
    seen.add(item.package.manifest.id)
    plugins.push(item)
  }
  if (root) {
    let names: string[] = []
    try {
      names = await readdir(root)
    } catch {
      names = []
    }
    for (const name of names.sort()) {
      const dir = join(root, name)
      const info = await stat(dir).catch(() => null)
      if (!info?.isDirectory()) continue
      const result = await loadPluginDir(dir)
      if (result.loaded) {
        if (seen.has(result.loaded.package.manifest.id)) {
          issues.push({ path: dir, pluginId: result.loaded.package.manifest.id, message: '插件 id 重复' })
          continue
        }
        seen.add(result.loaded.package.manifest.id)
        plugins.push(result.loaded)
      }
      issues.push(...result.issues)
    }
  }
  const records = recordsFromPackages(plugins.map((item) => item.package))
  return { plugins, records, issues }
}
