import { Notifications, Picker, host, openUrl as systemOpenUrl } from 'nsh'
import { moveToTrash, openPath as systemOpenPath, pickSavePath as systemPickSavePath } from 'nsh/desktop'
import { AlertDialog } from 'nsh/base'
import { ok, report, thrownError, type JsonValue, type PluginEffect } from './protocol'

export type ToastOptions = string | { title?: string; message?: string; tone?: 'ok' | 'err' }

export type ConfirmOptions = {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
}

export type CloseLauncherOptions = {
  restoreFocus?: boolean
  toast?: string
  tone?: 'ok' | 'err'
}

export type LaunchCommandOptions = {
  pluginId?: string
  command: string
  arguments?: Record<string, string | boolean>
  context?: Record<string, unknown>
  background?: boolean
}

export type ApplicationInfo = {
  name: string
  path?: string
  bundleId?: string
  icon?: string
}

export type WindowInfo = {
  application: string
  title: string
}

async function sendEffect(effect: PluginEffect): Promise<void> {
  await report(ok(null, effect))
}

async function callHost<T>(name: string, data: Record<string, unknown> = {}): Promise<T> {
  try {
    return (await host.call(name, data)) as T
  } catch (error) {
    throw thrownError(error)
  }
}

export async function showToast(options: ToastOptions): Promise<void> {
  const text =
    typeof options === 'string'
      ? options
      : [options.title, options.message].filter((item): item is string => typeof item === 'string' && item.length > 0).join(' · ')
  if (!text) return
  const tone = typeof options === 'string' ? 'ok' : (options.tone ?? 'ok')
  await sendEffect({ toast: { text, tone } })
}

export async function showHUD(title: string, options: { message?: string; tone?: 'ok' | 'err' } = {}): Promise<void> {
  await sendEffect({ hud: { title, ...(options.message ? { message: options.message } : {}) } })
}

export async function confirm(options: ConfirmOptions): Promise<boolean> {
  try {
    const result = await AlertDialog.show({
      title: options.title,
      description: options.message ?? null,
      actions: [
        { id: 'confirm', label: options.confirmLabel ?? '确定', role: options.destructive ? 'destructive' : 'default' },
        { id: 'cancel', label: options.cancelLabel ?? '取消', role: 'cancel' },
      ],
      closeOnEscape: true,
    })
    return result.action === 'confirm'
  } catch (error) {
    throw thrownError(error)
  }
}

export async function closeView(): Promise<void> {
  await sendEffect({ close: true })
}

export async function popToRoot(): Promise<void> {
  await closeView()
}

export async function closeLauncher(options: CloseLauncherOptions = {}): Promise<void> {
  await sendEffect({
    closeLauncher: true,
    ...(options.restoreFocus !== undefined ? { restoreFocus: options.restoreFocus } : {}),
    ...(options.toast ? { toast: { text: options.toast, tone: options.tone ?? 'ok' } } : {}),
  })
}

export async function openPluginSettings(): Promise<void> {
  await sendEffect({ openSettings: true })
}

export async function launchCommand(options: LaunchCommandOptions): Promise<void> {
  await sendEffect({
    run: {
      ...(options.pluginId ? { pluginId: options.pluginId } : {}),
      command: options.command,
      ...(options.arguments ? { arguments: options.arguments } : {}),
      ...(options.context ? { context: options.context as Record<string, JsonValue> } : {}),
      ...(options.background ? { background: true } : {}),
    },
  })
}

export async function updateCommandMetadata(metadata: { subtitle: string | null }): Promise<void> {
  await sendEffect({ metadata: { subtitle: metadata.subtitle } })
}

function looksLikeUrl(target: string): boolean {
  return /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(target) && !target.startsWith('file:')
}

function pathFromFileUrl(url: string): string {
  if (!url.startsWith('file://')) return url
  const raw = url.slice('file://'.length)
  if (raw.startsWith('/')) return decodeURIComponent(raw)
  const slash = raw.indexOf('/')
  if (slash < 0) return decodeURIComponent(raw)
  const host = decodeURIComponent(raw.slice(0, slash))
  const path = decodeURIComponent(raw.slice(slash))
  return host === 'localhost' ? path : `//${host}${path}`
}

export async function open(target: string): Promise<void> {
  if (looksLikeUrl(target)) {
    await openUrl(target)
    return
  }
  await openPath(target.startsWith('file://') ? pathFromFileUrl(target) : target)
}

export async function openUrl(url: string): Promise<void> {
  try {
    const result = await systemOpenUrl(url)
    if (!result.opened) throw thrownError({ code: 'failed', message: '没有应用能打开这个链接' })
  } catch (error) {
    throw thrownError(error)
  }
}

export async function openPath(path: string): Promise<void> {
  try {
    await systemOpenPath(path)
  } catch (error) {
    throw thrownError(error)
  }
}

export async function showInFinder(path: string): Promise<void> {
  await callHost('reveal', { path })
}

export const reveal = showInFinder

export async function trash(paths: string | string[]): Promise<void> {
  const list = Array.isArray(paths) ? paths : [paths]
  try {
    for (const path of list) await moveToTrash(path)
  } catch (error) {
    throw thrownError(error)
  }
}

export async function pickFiles(options: { multiple?: boolean; extensions?: string[] } = {}): Promise<string[]> {
  const result = await callHost<{ paths?: string[] }>('picker.pickFiles', {
    multiple: options.multiple ?? true,
    ...(options.extensions ? { extensions: options.extensions } : {}),
  })
  return result?.paths ?? []
}

export async function pickFolder(): Promise<string | null> {
  const result = await callHost<{ path?: string | null }>('picker.pickFolder', {})
  return result?.path ?? null
}

export async function pickImages(options: { multiple?: boolean } = {}): Promise<string[]> {
  try {
    const picked = await Picker.pickImages({ multiple: options.multiple ?? true })
    const out: string[] = []
    for (const item of picked) {
      const bytes = await item.file.bytes()
      const type = item.file.type || 'image/png'
      out.push(`data:${type};base64,${Buffer.from(bytes).toString('base64')}`)
    }
    return out
  } catch (error) {
    throw thrownError(error)
  }
}

export async function pickSavePath(options: { defaultName?: string; extensions?: string[] } = {}): Promise<string | null> {
  try {
    return await systemPickSavePath({
      ...(options.defaultName ? { fileName: options.defaultName } : {}),
      ...(options.extensions?.length ? { filters: [{ name: '文件', extensions: options.extensions }] } : {}),
    })
  } catch (error) {
    throw thrownError(error)
  }
}

export async function showNotification(options: { id: string; title: string; body?: string }): Promise<void> {
  try {
    await Notifications.show({ id: options.id, title: options.title, body: options.body ?? '' })
  } catch (error) {
    throw thrownError(error)
  }
}

export async function getSelectedText(): Promise<string> {
  const result = await callHost<{ text?: string }>('context.selectedText', {})
  const text = result?.text ?? ''
  if (!text) throw thrownError({ code: 'not-found', message: '没有选中的文本' })
  return text
}

export async function getSelectedFinderItems(): Promise<{ path: string }[]> {
  const result = await callHost<{ items?: { path: string }[] }>('context.finderItems', {})
  return result?.items ?? []
}

export async function getFrontmostApplication(): Promise<ApplicationInfo | null> {
  const result = await callHost<{ application?: ApplicationInfo | null }>('context.frontApp', {})
  return result?.application ?? null
}

export async function getFrontmostWindow(): Promise<WindowInfo | null> {
  const result = await callHost<{ window?: WindowInfo | null }>('context.frontWindow', {})
  return result?.window ?? null
}

export async function getApplications(): Promise<ApplicationInfo[]> {
  const result = await callHost<{ applications?: ApplicationInfo[] }>('apps.list', {})
  return result?.applications ?? []
}
