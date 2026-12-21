import type { PluginManifest, PluginRecord } from './types'
import { validatePluginManifest } from './validate'

export type PluginPackage = {
  manifest: PluginManifest
  manifestPath: string
  source: PluginRecord['source']
  builtin: boolean
  installedAt: number
}

export type DiscoveryIssue = {
  path: string
  pluginId?: string
  message: string
}

export type DiscoveryResult = {
  plugins: PluginPackage[]
  issues: DiscoveryIssue[]
}

export function discoverManifest(value: unknown, metadata: Omit<PluginPackage, 'manifest'>): { plugin: PluginPackage | null; issues: DiscoveryIssue[] } {
  const result = validatePluginManifest(value)
  return {
    plugin: result.manifest ? { ...metadata, manifest: result.manifest } : null,
    issues: result.issues
      .filter((item) => item.level === 'error')
      .map((item) => ({ path: item.path, message: `${item.code}: ${item.message}` })),
  }
}

export function recordsFromPackages(packages: PluginPackage[]): PluginRecord[] {
  return packages.map((item) => ({
    id: item.manifest.id,
    name: item.manifest.title,
    version: item.manifest.version,
    build: item.manifest.build,
    icon: item.manifest.icon,
    manifestPath: item.manifestPath,
    source: item.source,
    builtin: item.builtin,
    enabled: true,
    installedAt: item.installedAt,
    commands: item.manifest.commands,
  }))
}
