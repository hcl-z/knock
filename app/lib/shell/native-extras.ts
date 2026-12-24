import { nativeModule } from 'nsh'
import { withDismissSuppressed } from './state'

type NativeDialogs = {
  pickFiles(options: string): Promise<string>
  pickFolder(): Promise<string>
}

type NativeKeychain = {
  get(service: string, account: string): Promise<string>
  set(service: string, account: string, value: string): Promise<void>
  delete(service: string, account: string): Promise<void>
  deleteService(service: string): Promise<void>
}

type NativePasteboard = {
  writeFiles(paths: string): Promise<void>
}

type NativeScreen = {
  displays(): Promise<string>
  cursor(): Promise<string>
  capture(options: string): Promise<string>
  colorPick(): Promise<string>
  keyboardTap(key: string, modifiers: string): Promise<void>
  mouseMove(x: number, y: number): Promise<void>
  mouseClick(x: number, y: number, button: string, count: number): Promise<void>
  mouseDrag(fromX: number, fromY: number, toX: number, toY: number): Promise<void>
}

type NativeExtras = {
  Dialogs: NativeDialogs
  Keychain: NativeKeychain
  Pasteboard: NativePasteboard
  Screen: NativeScreen
}

let extras: NativeExtras | null = null
try {
  extras = nativeModule<NativeExtras>('plugins-native')
} catch {}

export function nativeExtrasAvailable(): boolean {
  return extras !== null
}

export async function pickFilePaths(options: { multiple?: boolean; extensions?: string[] }): Promise<string[]> {
  if (!extras?.Dialogs) throw new Error('当前平台暂不支持原生文件选择')
  const raw = await withDismissSuppressed(() => extras!.Dialogs.pickFiles(JSON.stringify(options)))
  const parsed = JSON.parse(raw) as { paths?: unknown }
  return Array.isArray(parsed.paths) ? parsed.paths.filter((item): item is string => typeof item === 'string') : []
}

export async function pickFolderPath(): Promise<string | null> {
  if (!extras?.Dialogs) throw new Error('当前平台暂不支持原生目录选择')
  const raw = await withDismissSuppressed(() => extras!.Dialogs.pickFolder())
  const parsed = JSON.parse(raw) as { path?: unknown }
  return typeof parsed.path === 'string' ? parsed.path : null
}

export async function keychainGet(service: string, account: string): Promise<string | null> {
  if (!extras?.Keychain) throw new Error('当前平台暂不支持系统钥匙串')
  const raw = await extras.Keychain.get(service, account)
  const parsed = JSON.parse(raw) as { found?: boolean; value?: unknown }
  if (!parsed.found) return null
  return typeof parsed.value === 'string' ? parsed.value : null
}

export async function keychainSet(service: string, account: string, value: string): Promise<void> {
  if (!extras?.Keychain) throw new Error('当前平台暂不支持系统钥匙串')
  await extras.Keychain.set(service, account, value)
}

export async function keychainDelete(service: string, account: string): Promise<void> {
  if (!extras?.Keychain) throw new Error('当前平台暂不支持系统钥匙串')
  await extras.Keychain.delete(service, account)
}

export async function keychainDeleteService(service: string): Promise<void> {
  if (!extras?.Keychain) throw new Error('当前平台暂不支持系统钥匙串')
  await extras.Keychain.deleteService(service)
}

export async function clipboardWriteFiles(paths: string[]): Promise<void> {
  if (!extras?.Pasteboard) throw new Error('当前平台暂不支持写入文件到剪贴板')
  await extras.Pasteboard.writeFiles(JSON.stringify(paths))
}

export type ScreenRect = { x: number; y: number; width: number; height: number }

export type ScreenDisplay = {
  id: number
  primary: boolean
  bounds: ScreenRect
  workArea: ScreenRect
  pixelWidth: number
  pixelHeight: number
  scaleFactor: number
  name?: string
}

export async function screenDisplays(): Promise<ScreenDisplay[]> {
  if (!extras?.Screen) throw new Error('当前平台暂不支持屏幕信息')
  const raw = await extras.Screen.displays()
  const parsed = JSON.parse(raw) as unknown
  return Array.isArray(parsed) ? (parsed as ScreenDisplay[]) : []
}

export async function screenCursor(): Promise<{ x: number; y: number }> {
  if (!extras?.Screen) throw new Error('当前平台暂不支持读取光标位置')
  const raw = await extras.Screen.cursor()
  const parsed = JSON.parse(raw) as { x?: unknown; y?: unknown }
  return {
    x: typeof parsed.x === 'number' ? parsed.x : 0,
    y: typeof parsed.y === 'number' ? parsed.y : 0,
  }
}

export async function screenCapture(options: { display?: number; rect?: ScreenRect }): Promise<string> {
  if (!extras?.Screen) throw new Error('当前平台暂不支持屏幕截图')
  const raw = await extras.Screen.capture(JSON.stringify(options))
  const parsed = JSON.parse(raw) as { dataUrl?: unknown }
  if (typeof parsed.dataUrl !== 'string') throw new Error('屏幕截图失败')
  return parsed.dataUrl
}

export async function screenColorPick(): Promise<string | null> {
  if (!extras?.Screen) throw new Error('当前平台暂不支持屏幕取色')
  const raw = await withDismissSuppressed(() => extras!.Screen.colorPick())
  const parsed = JSON.parse(raw) as { hex?: unknown }
  return typeof parsed.hex === 'string' ? parsed.hex : null
}

export async function screenKeyboardTap(key: string, modifiers: string[]): Promise<void> {
  if (!extras?.Screen) throw new Error('当前平台暂不支持模拟键盘输入')
  await extras.Screen.keyboardTap(key, JSON.stringify(modifiers))
}

export async function screenMouseMove(x: number, y: number): Promise<void> {
  if (!extras?.Screen) throw new Error('当前平台暂不支持模拟鼠标输入')
  await extras.Screen.mouseMove(x, y)
}

export async function screenMouseClick(x: number, y: number, button: string, count: number): Promise<void> {
  if (!extras?.Screen) throw new Error('当前平台暂不支持模拟鼠标输入')
  await extras.Screen.mouseClick(x, y, button, count)
}

export async function screenMouseDrag(fromX: number, fromY: number, toX: number, toY: number): Promise<void> {
  if (!extras?.Screen) throw new Error('当前平台暂不支持模拟鼠标输入')
  await extras.Screen.mouseDrag(fromX, fromY, toX, toY)
}
