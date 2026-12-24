import { CAPABILITY_META } from './capabilities'
import type { PluginCapabilities, PluginMode } from './types'

export type NshCapabilitiesJson = Record<string, unknown>

const SELECTION_RPCS = ['context.selectedText', 'context.finderItems', 'context.frontApp', 'context.frontWindow']
const APP_RPCS = ['apps.list', 'apps.icon']
const SECURE_RPCS = ['secureStorage.get', 'secureStorage.set', 'secureStorage.delete']
const SCREEN_INPUT_RPCS = ['screen.keyboardTap', 'screen.mouseMove', 'screen.mouseClick', 'screen.mouseDrag']

export function hostRpcsFor(capabilities: PluginCapabilities, background: boolean, mode: PluginMode = 'view'): string[] {
  const allow = (key: keyof PluginCapabilities): boolean => !background || CAPABILITY_META[key].allowBackground
  const rpcs = new Set<string>(['result', 'log', 'knock.run'])
  if (mode === 'view' && !background) rpcs.add('view.declare')
  for (const name of capabilities.host ?? []) rpcs.add(name)
  const clipboard = capabilities.clipboardWatch === true || (capabilities.clipboard === true && allow('clipboard'))
  if (clipboard) rpcs.add('clipboard.writeFiles')
  if (capabilities.picker && allow('picker')) {
    rpcs.add('picker.pickFiles')
    rpcs.add('picker.pickFolder')
  }
  if (capabilities.selection && allow('selection')) for (const name of SELECTION_RPCS) rpcs.add(name)
  if (capabilities.apps && allow('apps')) for (const name of APP_RPCS) rpcs.add(name)
  if (capabilities.secureStorage && allow('secureStorage')) for (const name of SECURE_RPCS) rpcs.add(name)
  if (capabilities.screen && allow('screen')) {
    rpcs.add('screen.displays')
    rpcs.add('screen.cursor')
    if (capabilities.screen.capture) rpcs.add('screen.capture')
    if (capabilities.screen.colorPick) rpcs.add('screen.colorPick')
    if (capabilities.screen.input) for (const name of SCREEN_INPUT_RPCS) rpcs.add(name)
  }
  return [...rpcs]
}

export function toNshCapabilities(
  capabilities: PluginCapabilities,
  options: { mode: PluginMode; background?: boolean } = { mode: 'view' },
): NshCapabilitiesJson {
  const out: NshCapabilitiesJson = {}
  const background = options.background === true
  const allow = (key: keyof PluginCapabilities): boolean =>
    !background || CAPABILITY_META[key].allowBackground
  if (capabilities.clipboardWatch) out.clipboard = true
  else if (capabilities.clipboard && allow('clipboard')) out.clipboard = true
  if (capabilities.picker && allow('picker')) out.picker = true
  if (capabilities.notifications && allow('notifications')) out.notifications = true
  if (capabilities.openUrl && allow('openUrl')) out.openUrl = true
  if (capabilities.network?.hosts.length && allow('network')) out.network = { hosts: capabilities.network.hosts }
  if (capabilities.fs && allow('fs')) {
    const fs: { read?: string[]; write?: string[] } = {}
    const read = new Set(capabilities.fs.read ?? [])
    const write = new Set(capabilities.fs.write ?? [])
    if (capabilities.storage) {
      read.add('${dataDir}')
      read.add('${cacheDir}')
      write.add('${dataDir}')
      write.add('${cacheDir}')
    }
    if (read.size > 0) fs.read = [...read]
    if (write.size > 0) fs.write = [...write]
    if (fs.read || fs.write) out.fs = fs
  } else if (capabilities.storage && allow('storage')) {
    out.fs = { read: ['${dataDir}', '${cacheDir}'], write: ['${dataDir}', '${cacheDir}'] }
  }
  out.host = hostRpcsFor(capabilities, background, options.mode)
  if (capabilities.windows && allow('windows')) {
    const kinds = capabilities.windows.kinds.filter((kind) => kind !== 'menu-bar')
    if (kinds.length > 0) out.windows = { kinds }
  }
  if (capabilities.webview && allow('webview')) {
    const webview: { hosts?: string[]; input?: boolean } = {}
    if (capabilities.webview.hosts?.length) webview.hosts = capabilities.webview.hosts
    if (capabilities.webview.input) webview.input = true
    out.webview = webview
  }
  if (capabilities.process?.execute.length && allow('process')) {
    out.process = {
      execute: capabilities.process.execute,
      ...(capabilities.process.env?.length ? { env: capabilities.process.env } : {}),
    }
  }
  return out
}

export function serializeNshCapabilities(capabilities: PluginCapabilities, options?: { mode: PluginMode; background?: boolean }): string {
  return JSON.stringify(toNshCapabilities(capabilities, options))
}
