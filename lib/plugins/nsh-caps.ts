import { CAPABILITY_META } from './capabilities'
import type { PluginCapabilities, PluginMode } from './types'

export type NshCapabilitiesJson = Record<string, unknown>

export function toNshCapabilities(
  capabilities: PluginCapabilities,
  options: { mode: PluginMode; background?: boolean } = { mode: 'view' },
): NshCapabilitiesJson {
  const out: NshCapabilitiesJson = {}
  const allow = (key: keyof PluginCapabilities): boolean =>
    !options.background || CAPABILITY_META[key].allowBackground
  if (capabilities.clipboardWatch) out.clipboard = true
  else if (capabilities.clipboard && allow('clipboard')) out.clipboard = true
  if (capabilities.picker && allow('picker')) out.picker = true
  if (capabilities.notifications && allow('notifications')) out.notifications = true
  if (capabilities.openUrl && allow('openUrl')) out.openUrl = true
  if (capabilities.network?.hosts.length && allow('network')) out.network = { hosts: capabilities.network.hosts }
  if (capabilities.fs && allow('fs')) {
    const fs: { read?: string[]; write?: string[] } = {}
    if (capabilities.fs.read?.length) fs.read = capabilities.fs.read
    if (capabilities.fs.write?.length) fs.write = capabilities.fs.write
    if (fs.read || fs.write) out.fs = fs
  }
  const host = new Set<string>(capabilities.host ?? [])
  host.add('result')
  out.host = [...host]
  if (capabilities.windows && allow('windows')) {
    const kinds = capabilities.windows.kinds.filter((kind) => kind !== 'menu-bar')
    if (kinds.length > 0) out.windows = { kinds }
  }
  return out
}

export function serializeNshCapabilities(capabilities: PluginCapabilities, options?: { mode: PluginMode; background?: boolean }): string {
  return JSON.stringify(toNshCapabilities(capabilities, options))
}
