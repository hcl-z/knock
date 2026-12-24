import { platform } from 'nsh'
import { revealPath } from 'nsh/desktop'
import { readFile } from 'fs/promises'
import type { LoadedPlugin } from '../plugins/loader'
import { resolveArguments } from '../plugins/runtime'
import type { JsonValue } from '../plugins/types'
import { apps, hideLauncherWindow, showLauncherWindow } from './state'
import { closeRunning, findCommand, runCommandAction } from './commands'
import { defaultArgumentValues } from './data'
import { applyViewDeclare } from './view-bars'
import {
  accessibilityTrusted,
  activeTarget,
  finderSelectedPaths,
  requestAccessibilityTrust,
  selectedTextFor,
  windowFor,
} from './focus'
import {
  clipboardWriteFiles,
  keychainDelete,
  keychainGet,
  keychainSet,
  pickFilePaths,
  pickFolderPath,
  screenCapture,
  screenColorPick,
  screenCursor,
  screenDisplays,
  screenKeyboardTap,
  screenMouseClick,
  screenMouseDrag,
  screenMouseMove,
} from './native-extras'

export type RpcReply =
  | { ok: true; value: unknown }
  | { ok: false; error: { code: string; message: string } }

export type MiniRpcReply = (payload: { id: number; reply: RpcReply }) => void

export type MiniRpcHandler = (
  plugin: LoadedPlugin,
  commandName: string,
  data: unknown,
  reply: MiniRpcReply,
) => void

function rpcOk(value: unknown): RpcReply {
  return { ok: true, value }
}

function rpcError(code: string, message: string): RpcReply {
  return { ok: false, error: { code, message } }
}

function recordOf(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function stringOf(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function screenFailure(error: unknown): RpcReply {
  const message = error instanceof Error ? error.message : String(error)
  if (message.includes('授权') || message.includes('暂不支持')) return rpcError('unsupported', message)
  return rpcError('failed', message)
}

function mapShellError(error: unknown): RpcReply {
  if (typeof error === 'object' && error !== null) {
    const record = error as { code?: unknown; message?: unknown }
    const code = typeof record.code === 'string' ? record.code : 'failed'
    const mapped =
      code === 'ERR_ACCESS_DENIED'
        ? 'capability-denied'
        : code === 'ERR_FEATURE_UNAVAILABLE_ON_PLATFORM'
          ? 'unsupported'
          : code === 'not-found' || code === 'conflict' || code === 'invalid-arguments' || code === 'unsupported'
            ? code
            : 'failed'
    const message = typeof record.message === 'string' ? record.message : String(error)
    return rpcError(mapped, message)
  }
  return rpcError('failed', String(error))
}

const iconCache = new Map<string, string | null>()

async function iconDataUrl(icon: string | null | undefined): Promise<string | null> {
  if (!icon) return null
  if (icon.startsWith('data:')) return icon
  if (iconCache.has(icon)) return iconCache.get(icon) ?? null
  try {
    const bytes = await readFile(icon)
    const buffer = typeof bytes === 'string' ? Buffer.from(bytes) : Buffer.from(bytes as Uint8Array)
    const url = `data:image/png;base64,${buffer.toString('base64')}`
    iconCache.set(icon, url)
    return url
  } catch {
    iconCache.set(icon, null)
    return null
  }
}

async function applicationsPayload(): Promise<unknown[]> {
  const list = apps()
  const out: unknown[] = []
  for (const app of list) {
    const icon = await iconDataUrl(app.icon)
    out.push({
      name: app.name,
      path: app.path,
      ...(app.id ? { bundleId: app.id } : {}),
      ...(icon ? { icon } : {}),
    })
  }
  return out
}

function runPayload(plugin: LoadedPlugin, params: unknown): RpcReply {
  const record = recordOf(params)
  const targetPluginId =
    typeof record.pluginId === 'string' && record.pluginId ? record.pluginId : plugin.package.manifest.id
  const commandName = stringOf(record.command)
  if (!commandName) return rpcError('invalid-arguments', '缺少 command')
  const found = findCommand(targetPluginId, commandName)
  if (!found) return rpcError('not-found', `找不到命令 ${targetPluginId}:${commandName}`)
  const rawArguments = recordOf(record.arguments)
  const values: Record<string, string | boolean> = {}
  for (const [key, item] of Object.entries(rawArguments)) {
    if (typeof item === 'string' || typeof item === 'boolean') values[key] = item
  }
  const definitions = found.record.command.arguments ?? []
  const resolved = resolveArguments(found.record.command, { ...defaultArgumentValues(definitions), ...values })
  if (!resolved.ok) return rpcError(resolved.error.code, resolved.error.message)
  const launchContext = record.context && typeof record.context === 'object' && !Array.isArray(record.context)
    ? (record.context as Record<string, JsonValue>)
    : undefined
  const background = record.background === true
  setTimeout(() => {
    closeRunning()
    runCommandAction(targetPluginId, commandName, resolved.value, {
      launchContext,
      background,
      direct: true,
      launchType: 'run',
    })
  }, 10)
  return rpcOk(null)
}

async function dispatch(plugin: LoadedPlugin, method: string, params: unknown, commandName: string): Promise<RpcReply> {
  const record = recordOf(params)
  if (method === 'view.declare') {
    const outcome = applyViewDeclare(plugin.package.manifest.id, commandName, params)
    return outcome.ok ? rpcOk(null) : rpcError(outcome.code, outcome.message)
  }
  if (method === 'knock.run') return runPayload(plugin, params)
  if (method === 'reveal') {
    const path = stringOf(record.path)
    if (!path) return rpcError('invalid-arguments', '缺少 path')
    await revealPath(path)
    return rpcOk(null)
  }
  if (method === 'apps.list') return rpcOk({ applications: await applicationsPayload() })
  if (method === 'apps.icon') {
    const path = stringOf(record.path)
    const app = apps().find((item) => item.path === path || item.id === path)
    return rpcOk({ icon: await iconDataUrl(app?.icon) })
  }
  if (method === 'context.frontApp') {
    const target = activeTarget()
    if (!target) return rpcOk({ application: null })
    const app = apps().find(
      (item) => (target.bundle && item.id === target.bundle) || (target.name && item.name === target.name),
    )
    return rpcOk({
      application: {
        name: target.name ?? app?.name ?? '',
        ...(app?.path ? { path: app.path } : {}),
        ...(target.bundle ? { bundleId: target.bundle } : {}),
      },
    })
  }
  if (method === 'context.frontWindow') {
    const target = activeTarget()
    if (!target) return rpcOk({ window: null })
    const window = windowFor(target.pid)
    return rpcOk({
      window: window ?? { application: target.name ?? '', title: '' },
    })
  }
  if (method === 'context.selectedText') {
    if (platform.os !== 'macos') return rpcError('unsupported', '当前平台暂不支持读取选中文本')
    if (!accessibilityTrusted()) {
      requestAccessibilityTrust()
      return rpcError('unsupported', '需要在系统设置中授权辅助功能')
    }
    const target = activeTarget()
    if (!target) return rpcError('not-found', '没有选中的文本')
    const text = selectedTextFor(target.pid)
    if (!text) return rpcError('not-found', '没有选中的文本')
    return rpcOk({ text })
  }
  if (method === 'context.finderItems') {
    if (platform.os !== 'macos') return rpcError('unsupported', '当前平台暂不支持读取访达选中项')
    const paths = finderSelectedPaths()
    return rpcOk({ items: paths.map((path) => ({ path })) })
  }
  if (method === 'picker.pickFiles') {
    if (platform.os !== 'macos') return rpcError('unsupported', '当前平台暂不支持原生文件选择')
    const multiple = record.multiple !== false
    const extensions = Array.isArray(record.extensions)
      ? record.extensions.filter((item): item is string => typeof item === 'string')
      : undefined
    try {
      const paths = await pickFilePaths({ multiple, ...(extensions ? { extensions } : {}) })
      return rpcOk({ paths })
    } catch (error) {
      return rpcError('unsupported', error instanceof Error ? error.message : String(error))
    }
  }
  if (method === 'picker.pickFolder') {
    if (platform.os !== 'macos') return rpcError('unsupported', '当前平台暂不支持原生目录选择')
    try {
      return rpcOk({ path: await pickFolderPath() })
    } catch (error) {
      return rpcError('unsupported', error instanceof Error ? error.message : String(error))
    }
  }
  if (method === 'secureStorage.get' || method === 'secureStorage.set' || method === 'secureStorage.delete') {
    if (platform.os !== 'macos') return rpcError('unsupported', '当前平台暂不支持系统钥匙串')
    const service = `knock:${plugin.package.manifest.id}`
    const account = stringOf(record.key)
    if (!account) return rpcError('invalid-arguments', '缺少 key')
    try {
      if (method === 'secureStorage.get') return rpcOk({ value: await keychainGet(service, account) })
      if (method === 'secureStorage.set') {
        await keychainSet(service, account, stringOf(record.value))
        return rpcOk(null)
      }
      await keychainDelete(service, account)
      return rpcOk(null)
    } catch (error) {
      return rpcError('failed', error instanceof Error ? error.message : String(error))
    }
  }
  if (method === 'clipboard.writeFiles') {
    if (platform.os !== 'macos') return rpcError('unsupported', '当前平台暂不支持写入文件到剪贴板')
    const paths = Array.isArray(record.paths)
      ? record.paths.filter((item): item is string => typeof item === 'string')
      : []
    try {
      await clipboardWriteFiles(paths)
      return rpcOk(null)
    } catch (error) {
      return rpcError('failed', error instanceof Error ? error.message : String(error))
    }
  }
  if (method === 'screen.displays') {
    if (platform.os !== 'macos') return rpcError('unsupported', '当前平台暂不支持屏幕信息')
    try {
      return rpcOk({ displays: await screenDisplays() })
    } catch (error) {
      return screenFailure(error)
    }
  }
  if (method === 'screen.cursor') {
    if (platform.os !== 'macos') return rpcError('unsupported', '当前平台暂不支持读取光标位置')
    try {
      return rpcOk({ point: await screenCursor() })
    } catch (error) {
      return screenFailure(error)
    }
  }
  if (method === 'screen.capture') {
    if (platform.os !== 'macos') return rpcError('unsupported', '当前平台暂不支持屏幕截图')
    const options: { display?: number; rect?: { x: number; y: number; width: number; height: number } } = {}
    const display = finiteNumber(record.display)
    if (display !== null) options.display = display
    if (record.rect !== undefined && record.rect !== null) {
      if (typeof record.rect !== 'object' || Array.isArray(record.rect)) {
        return rpcError('invalid-arguments', 'rect 必须是 { x, y, width, height }')
      }
      const rect = record.rect as Record<string, unknown>
      const x = finiteNumber(rect.x)
      const y = finiteNumber(rect.y)
      const width = finiteNumber(rect.width)
      const height = finiteNumber(rect.height)
      if (x === null || y === null || width === null || height === null) {
        return rpcError('invalid-arguments', 'rect 需要 x、y、width、height 四个数字')
      }
      options.rect = { x, y, width, height }
    }
    try {
      return rpcOk({ dataUrl: await screenCapture(options) })
    } catch (error) {
      return screenFailure(error)
    }
  }
  if (method === 'screen.colorPick') {
    if (platform.os !== 'macos') return rpcError('unsupported', '当前平台暂不支持屏幕取色')
    try {
      hideLauncherWindow()
      return rpcOk({ hex: await screenColorPick() })
    } catch (error) {
      return screenFailure(error)
    } finally {
      showLauncherWindow()
    }
  }
  if (method === 'screen.keyboardTap') {
    if (platform.os !== 'macos') return rpcError('unsupported', '当前平台暂不支持模拟键盘输入')
    const key = stringOf(record.key).trim()
    if (!key) return rpcError('invalid-arguments', '缺少 key')
    const modifiers = Array.isArray(record.modifiers)
      ? record.modifiers.filter((item): item is string => typeof item === 'string')
      : []
    try {
      await screenKeyboardTap(key, modifiers)
      return rpcOk(null)
    } catch (error) {
      return screenFailure(error)
    }
  }
  if (method === 'screen.mouseMove') {
    if (platform.os !== 'macos') return rpcError('unsupported', '当前平台暂不支持模拟鼠标输入')
    const x = finiteNumber(record.x)
    const y = finiteNumber(record.y)
    if (x === null || y === null) return rpcError('invalid-arguments', '需要 x、y 两个数字')
    try {
      await screenMouseMove(x, y)
      return rpcOk(null)
    } catch (error) {
      return screenFailure(error)
    }
  }
  if (method === 'screen.mouseClick') {
    if (platform.os !== 'macos') return rpcError('unsupported', '当前平台暂不支持模拟鼠标输入')
    const x = finiteNumber(record.x)
    const y = finiteNumber(record.y)
    if (x === null || y === null) return rpcError('invalid-arguments', '需要 x、y 两个数字')
    const button = stringOf(record.button).trim() || 'left'
    if (button !== 'left' && button !== 'right' && button !== 'middle') {
      return rpcError('invalid-arguments', 'button 只能是 left、right 或 middle')
    }
    const rawCount = finiteNumber(record.count)
    const count = rawCount === null ? 1 : Math.trunc(rawCount)
    if (count < 1 || count > 3) return rpcError('invalid-arguments', 'count 只能是 1 到 3')
    try {
      await screenMouseClick(x, y, button, count)
      return rpcOk(null)
    } catch (error) {
      return screenFailure(error)
    }
  }
  if (method === 'screen.mouseDrag') {
    if (platform.os !== 'macos') return rpcError('unsupported', '当前平台暂不支持模拟鼠标输入')
    const fromX = finiteNumber(record.fromX)
    const fromY = finiteNumber(record.fromY)
    const toX = finiteNumber(record.toX)
    const toY = finiteNumber(record.toY)
    if (fromX === null || fromY === null || toX === null || toY === null) {
      return rpcError('invalid-arguments', '需要 fromX、fromY、toX、toY 四个数字')
    }
    try {
      await screenMouseDrag(fromX, fromY, toX, toY)
      return rpcOk(null)
    } catch (error) {
      return screenFailure(error)
    }
  }
  return rpcError('not-found', `未知宿主方法：${method}`)
}

export function handleMiniRpc(
  plugin: LoadedPlugin,
  commandName: string,
  data: unknown,
  reply: MiniRpcReply,
) {
  const record = recordOf(data)
  const id = typeof record.id === 'number' ? record.id : null
  const method = stringOf(record.method)
  if (id === null || !method) return
  void dispatch(plugin, method, record.params, commandName)
    .catch((error) => mapShellError(error))
    .then((result) => {
      try {
        reply({ id, reply: result })
      } catch {}
    })
}
