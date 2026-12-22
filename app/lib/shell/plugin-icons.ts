import { signal } from 'nsh'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { iconNameOf, type IconName } from '../icons'
import type { LoadedPlugin } from '../plugins/loader'

export type PluginIconSpec =
  | { kind: 'icon'; name: IconName }
  | { kind: 'image'; src: string }
  | { kind: 'glyph'; text: string }

export const pluginIconImages = signal<Record<string, string>>({})
const loading = new Set<string>()

function isImageUrl(value: string): boolean {
  return value.startsWith('data:') || value.startsWith('http://') || value.startsWith('https://')
}

function mimeOf(path: string): string {
  const lower = path.toLowerCase()
  if (lower.endsWith('.svg')) return 'image/svg+xml'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.gif')) return 'image/gif'
  if (lower.endsWith('.heic')) return 'image/heic'
  return 'image/png'
}

function iconKey(plugin: LoadedPlugin, icon: string): string {
  const manifest = plugin.package.manifest
  return `${manifest.id}:${manifest.version}+${manifest.build}:${plugin.dev?.revision ?? ''}:${icon}`
}

export function pluginGlyph(icon: string): string {
  const value = icon.trim()
  if (!value) return '?'
  if (!value.includes('.')) return value
  const base = value.slice(value.lastIndexOf('/') + 1)
  return base.slice(0, 1).toUpperCase() || '?'
}

async function loadIconImage(plugin: LoadedPlugin, icon: string, key: string) {
  if (loading.has(key)) return
  loading.add(key)
  try {
    let src: string
    if (plugin.dev) {
      const response = await fetch(`${plugin.dev.url}/t/${plugin.dev.token}/r/${plugin.dev.revision}/${icon}`)
      if (!response.ok) return
      const bytes = Buffer.from(new Uint8Array(await response.arrayBuffer()))
      const type = response.headers.get('content-type')?.split(';')[0]?.trim() || mimeOf(icon)
      src = `data:${type};base64,${bytes.toString('base64')}`
    } else if (plugin.packageDir) {
      const bytes = await readFile(join(plugin.packageDir, icon))
      const buffer = typeof bytes === 'string' ? Buffer.from(bytes) : Buffer.from(bytes as Uint8Array)
      src = `data:${mimeOf(icon)};base64,${buffer.toString('base64')}`
    } else {
      return
    }
    pluginIconImages.update((map) => ({ ...map, [key]: src }))
  } catch {
  } finally {
    loading.delete(key)
  }
}

export function resolvePluginIcon(plugin: LoadedPlugin | null, icon: string | null | undefined): PluginIconSpec {
  const value = (icon ?? '').trim()
  if (!value) return { kind: 'glyph', text: '?' }
  const name = iconNameOf(value)
  if (name) return { kind: 'icon', name }
  if (isImageUrl(value)) return { kind: 'image', src: value }
  if (plugin) {
    const key = iconKey(plugin, value)
    const cached = pluginIconImages()[key]
    if (cached) return { kind: 'image', src: cached }
    void loadIconImage(plugin, value, key)
  }
  return { kind: 'glyph', text: pluginGlyph(value) }
}

export function preloadPluginIcons(plugins: LoadedPlugin[]) {
  for (const plugin of plugins) {
    resolvePluginIcon(plugin, plugin.package.manifest.icon)
    for (const command of plugin.package.manifest.commands) resolvePluginIcon(plugin, command.icon)
  }
}
