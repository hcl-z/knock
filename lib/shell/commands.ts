import { Clipboard, Notifications } from 'nsh'
import { writeFile } from 'fs/promises'
import { matchCommands, matchPlugins, type CommandRecord } from '../plugins/command-index'
import { matchEntries } from '../plugins/match'
import type { LoadedPlugin } from '../plugins/loader'
import { resolveArguments, parseDuration, DEFAULT_TIMEOUT_MS } from '../plugins/runtime'
import { recordUsage, serializeUsage } from '../plugins/usage'
import {
  fileTriggerPayload,
  imageTriggerPayload,
  matchFileTriggers,
  matchImageTriggers,
  matchTextTriggers,
  textTriggerPayload,
} from '../plugins/triggers'
import { permissionsForManifest } from '../plugins/capabilities'
import { parsePluginEffect } from '../plugins/result'
import type { PluginEffect, PluginResult, TriggerFile, TriggerPayload } from '../plugins/types'
import { launchApp, type AppEntry } from '../apps'
import { iconNameOf, type IconName } from '../icons'
import {
  actionsOpen,
  appSettings,
  apps,
  argumentForm,
  clipboardFiles,
  droppedFiles,
  hideLauncher,
  log,
  pastedImage,
  plugins,
  query,
  refs,
  running,
  selected,
  showToast,
  suggestions,
  usage,
  usageFile,
  view,
  visible,
} from './state'
import { shortenHome } from './paths'
import { allowFocusRestore, canPaste, sendPaste, shouldNoticePaste, suppressFocusRestore } from './focus'
import { buildConfig, commandRecords, defaultArgumentValues, storedPreferenceValues } from './data'
import { runMenuBarCommand } from './background'
import { fileHits, fileHitsQuery } from './files'
import type { ListItem, Row, Section } from './types'

function appKey(app: AppEntry): string {
  return `app:${app.id ?? app.path}`
}

export async function clipboardImagePayload(): Promise<TriggerPayload | null> {
  try {
    const image = await Clipboard.readImage()
    if (!image) {
      showToast('剪贴板没有图片', 'err')
      return null
    }
    const match = /^data:([^;,]+)/.exec(image.url)
    return imageTriggerPayload({ url: image.url, type: match?.[1] ?? 'image/png' })
  } catch (error) {
    showToast(`读取剪贴板图片失败：${String(error)}`, 'err')
    return null
  }
}

function filesSummary(files: TriggerFile[]): string {
  const names = files.map((file) => file.name)
  if (names.length <= 2) return names.join('、')
  return `${names.slice(0, 2).join('、')} 等 ${names.length} 个文件`
}

export function sections(): Section[] {
  const text = query().trim()
  const all = commandRecords()
  const records = all.map((item) => item.record)
  const byPlugin = new Map(plugins().map((plugin) => [plugin.package.manifest.id, plugin]))
  const out: Section[] = []

  const files = droppedFiles()
  if (files.length > 0) {
    const rows: Row[] = matchFileTriggers(records, files).flatMap(({ command, trigger }) => {
      const plugin = byPlugin.get(command.pluginId)
      if (!plugin) return []
      const label = trigger.label ?? `文件：${files.map((file) => file.name).join('、')}`
      return [
        {
          kind: 'trigger' as const,
          key: `file:${command.id}`,
          record: command,
          plugin,
          label,
          score: 0,
          payload: fileTriggerPayload(files),
        },
      ]
    })
    const imageFile = files.find((file) => !file.isDirectory && (file.type ?? '').startsWith('image/'))
    if (imageFile) {
      for (const { command, trigger } of matchImageTriggers(records)) {
        if (rows.some((row) => row.kind === 'trigger' && row.record.id === command.id)) continue
        const plugin = byPlugin.get(command.pluginId)
        if (!plugin) continue
        rows.push({
          kind: 'trigger',
          key: `image:${command.id}`,
          record: command,
          plugin,
          label: trigger.label ?? `图片：${imageFile.name}`,
          score: 0,
          payload: imageTriggerPayload({ path: imageFile.path, type: imageFile.type }),
        })
      }
    }
    if (rows.length > 0) out.push({ title: '文件触发', rows })
  }

  const clipboard = clipboardFiles()
  if (!text && files.length === 0 && clipboard.length > 0) {
    const names = clipboard.map((file) => file.name).join('、')
    const rows: Row[] = [{ kind: 'clipboard', key: 'clipboard:path', files: clipboard, score: 0 }]
    for (const { command, trigger } of matchFileTriggers(records, clipboard)) {
      const plugin = byPlugin.get(command.pluginId)
      if (!plugin) continue
      rows.push({
        kind: 'trigger',
        key: `clipboard-file:${command.id}`,
        record: command,
        plugin,
        label: trigger.label ?? `文件：${names}`,
        score: 0,
        payload: fileTriggerPayload(clipboard),
      })
    }
    const imageFile =
      clipboard.length === 1 && !clipboard[0].isDirectory && (clipboard[0].type ?? '').startsWith('image/')
        ? clipboard[0]
        : null
    if (imageFile) {
      for (const { command, trigger } of matchImageTriggers(records)) {
        if (rows.some((row) => row.kind === 'trigger' && row.record.id === command.id)) continue
        const plugin = byPlugin.get(command.pluginId)
        if (!plugin) continue
        rows.push({
          kind: 'trigger',
          key: `clipboard-image-file:${command.id}`,
          record: command,
          plugin,
          label: trigger.label ?? `图片：${imageFile.name}`,
          score: 0,
          payload: imageTriggerPayload({ path: imageFile.path, type: imageFile.type }),
        })
      }
    }
    out.push({ title: '剪贴板文件', rows })
  }

  if (text) {
    const textRows: Row[] = matchTextTriggers(records, query()).flatMap(({ command, trigger }) => {
      const plugin = byPlugin.get(command.pluginId)
      if (!plugin) return []
      return [
        {
          kind: 'trigger' as const,
          key: `text:${command.id}`,
          record: command,
          plugin,
          label: trigger.label ?? `文本：${query().slice(0, 30)}`,
          score: 0,
          payload: textTriggerPayload(query()),
        },
      ]
    })
    if (textRows.length > 0) out.push({ title: '文本触发', rows: textRows })
  }

  const imagePayload = pastedImage()
  if (!text && (imagePayload || suggestions().items.length > 0)) {
    const imageRows: Row[] = matchImageTriggers(records).flatMap(({ command, trigger }): Row[] => {
      const plugin = byPlugin.get(command.pluginId)
      if (!plugin) return []
      const label = trigger.label ?? '剪贴板图片'
      if (imagePayload) {
        return [
          {
            kind: 'trigger' as const,
            key: `clipboard-image:${command.id}`,
            record: command,
            plugin,
            label,
            score: 0,
            payload: imagePayload,
          },
        ]
      }
      return [
        {
          kind: 'trigger' as const,
          key: `clipboard-image:${command.id}`,
          record: command,
          plugin,
          label,
          score: 0,
          resolve: clipboardImagePayload,
        },
      ]
    })
    if (imageRows.length > 0) out.push({ title: '图片触发', rows: imageRows })
  }

  const commandRows: Row[] = matchCommands(records, text, { usage: usage(), pinyin: appSettings().pinyinSearch })
    .flatMap((match) => {
      const plugin = byPlugin.get(match.pluginId)
      return plugin ? [{ kind: 'command' as const, key: match.id, record: match, plugin, score: match.score }] : []
    })
    .slice(0, 12)
  if (commandRows.length > 0) out.push({ title: text ? '命令' : '建议', rows: commandRows })

  if (text) {
    const pluginRows: Row[] = matchPlugins(
      plugins().map((plugin) => ({
        id: plugin.package.manifest.id,
        title: plugin.package.manifest.title,
        description: plugin.package.manifest.description,
        keywords: [...(plugin.package.manifest.keywords ?? []), plugin.package.manifest.name],
      })),
      text,
      { pinyin: appSettings().pinyinSearch },
    )
      .slice(0, 6)
      .flatMap((match) => {
        const plugin = byPlugin.get(match.pluginId)
        return plugin ? [{ kind: 'plugin' as const, key: `plugin:${match.pluginId}`, plugin, score: match.score }] : []
      })
    if (pluginRows.length > 0) out.push({ title: '插件', rows: pluginRows })
  }

  const appList = apps()
  let appRows: Row[]
  if (text) {
    const byKey = new Map(appList.map((app) => [appKey(app), app]))
    appRows = matchEntries(
      appList.map((app) => ({ key: appKey(app), kind: 'app' as const, title: app.name })),
      text,
      { pinyin: appSettings().pinyinSearch },
    ).flatMap((hit) => {
      const app = byKey.get(hit.key)
      return app
        ? [
            {
              kind: 'app' as const,
              key: hit.key,
              name: app.name,
              path: app.path,
              icon: app.icon,
              launch: app.launch,
              score: hit.score,
            },
          ]
        : []
    })
  } else {
    appRows = appList.map((app) => ({
      kind: 'app' as const,
      key: appKey(app),
      name: app.name,
      path: app.path,
      icon: app.icon,
      launch: app.launch,
      score: 0,
    }))
  }
  if (appRows.length > 0) out.push({ title: 'App', rows: appRows })

  if (text && fileHitsQuery() === text) {
    const fileRows: Row[] = fileHits().map((hit) => ({
      kind: 'file' as const,
      key: `file:${hit.path}`,
      name: hit.name,
      path: hit.path,
      dir: hit.dir,
      isDir: hit.isDir,
      mtime: hit.mtime,
      score: 0,
    }))
    if (fileRows.length > 0) out.push({ title: '文件', rows: fileRows })
  }
  return out
}

export function flatRows(): Row[] {
  return sections().flatMap((section) => section.rows)
}

export function listItems(): ListItem[] {
  const list = sections()
  const out: ListItem[] = []
  let offset = 0
  for (const section of list) {
    out.push({
      key: `header:${section.title}:${offset}`,
      header: section.title,
      title: '',
      subtitle: null,
      source: '',
      permissions: null,
      glyph: '',
      iconName: null,
      iconImage: null,
      index: -1,
      row: null,
    })
    for (const row of section.rows) {
      let title: string
      let subtitle: string | undefined
      let source: string
      let glyph: string
      let iconName: IconName | null = null
      let iconImage: string | null = null
      let permissions = ''
      if (row.kind === 'command' || row.kind === 'trigger') {
        title = row.record.title
        subtitle = row.kind === 'trigger' ? row.label : (row.record.subtitle ?? row.record.description)
        source = row.record.pluginName
        iconName = iconNameOf(row.record.icon)
        glyph = iconName ? '' : commandGlyph(row.record.icon)
        permissions = appSettings().showPermissions ? permissionsForManifest(row.plugin.package.manifest).capabilities.map((item) => item.label).join('、') : ''
      } else if (row.kind === 'plugin') {
        const manifest = row.plugin.package.manifest
        title = manifest.title
        subtitle = manifest.description
        source = '插件'
        iconName = iconNameOf(manifest.icon)
        glyph = iconName ? '' : commandGlyph(manifest.icon)
        permissions = appSettings().showPermissions ? permissionsForManifest(manifest).capabilities.map((item) => item.label).join('、') : ''
      } else if (row.kind === 'clipboard') {
        title = '复制路径'
        subtitle = filesSummary(row.files)
        source = '剪贴板'
        iconName = 'copy'
        glyph = iconName ? '' : 'C'
      } else if (row.kind === 'file') {
        title = row.name
        subtitle = shortenHome(row.dir)
        source = '文件'
        iconName = fileIconName(row.name, row.isDir)
        glyph = iconName ? '' : 'F'
      } else {
        title = row.name
        subtitle = undefined
        source = 'App'
        iconImage = row.icon
        glyph = row.name.slice(0, 1).toUpperCase()
      }
      out.push({
        key: row.key,
        header: null,
        title,
        subtitle: subtitle ?? null,
        source,
        permissions: permissions || null,
        glyph,
        iconName,
        iconImage,
        index: offset,
        row,
      })
      offset += 1
    }
  }
  return out
}

export function items(): ListItem[] {
  return listItems()
}

export function rowCount(): number {
  return listItems().filter((item) => item.row).length
}

export function currentRow(): Row | null {
  const rows = flatRows()
  if (rows.length === 0) return null
  return rows[Math.max(0, Math.min(selected(), rows.length - 1))] ?? null
}

export function revealSelected() {
  if (!refs.resultsList) return
  const index = listItems().findIndex((item) => item.row !== null && item.index === selected())
  if (index >= 0) refs.resultsList.scrollToIndex({ index, animated: true, viewPosition: 0.4 })
}

export function moveSelection(delta: number) {
  const count = rowCount()
  if (count === 0) return
  selected.set((Math.max(0, Math.min(selected(), count - 1)) + delta + count) % count)
  revealSelected()
}

export function closeRunning() {
  refs.miniRef?.command('stop', {})
  refs.miniRef = null
  running.set(null)
  actionsOpen.set(false)
}

export function launchCommand(
  record: CommandRecord,
  plugin: LoadedPlugin,
  source: string,
  arguments_: Record<string, string | boolean>,
  trigger?: TriggerPayload,
) {
  closeRunning()
  const noView = record.mode === 'no-view' || record.mode === 'menu-bar'
  const timeoutMs = (record.command.timeout ? parseDuration(record.command.timeout) : null) ?? DEFAULT_TIMEOUT_MS
  running.set({
    record,
    plugin,
    source,
    arguments: arguments_,
    trigger,
    nonce: 0,
    config: buildConfig(plugin, record, source, arguments_, 0, trigger),
    timeoutMs,
    noView,
  })
  const nextUsage = recordUsage(usage(), record.id, Date.now())
  usage.set(nextUsage)
  if (usageFile) void writeFile(usageFile, serializeUsage(nextUsage)).catch(() => {})
  droppedFiles.set([])
  clipboardFiles.set([])
  pastedImage.set(null)
  log(`运行 ${record.id}`)
  if (noView) {
    setTimeout(() => {
      if (running()?.config) closeRunning()
    }, timeoutMs + 500)
  }
}

export function refreshRunning() {
  const current = running()
  if (!current) return
  const nonce = current.nonce + 1
  running.set({
    ...current,
    nonce,
    config: buildConfig(current.plugin, current.record, current.source, current.arguments, nonce, current.trigger),
  })
}

export function findCommand(pluginId: string, commandName: string): { record: CommandRecord; plugin: LoadedPlugin } | null {
  return (
    commandRecords().find(
      (item) => item.record.pluginId === pluginId && item.record.command.name === commandName,
    ) ?? null
  )
}

export function openArgumentForm(record: CommandRecord, plugin: LoadedPlugin, source: string) {
  const definitions = record.command.arguments ?? []
  actionsOpen.set(false)
  argumentForm.set({ record, plugin, source, values: defaultArgumentValues(definitions), error: null })
  view.set('arguments')
}

export function runCommandAction(pluginId: string, commandName: string, values?: Record<string, string | boolean>) {
  const found = findCommand(pluginId, commandName)
  if (!found) {
    showToast('找不到命令', 'err')
    return
  }
  const { record, plugin } = found
  const source = plugin.bundles[record.command.name]
  if (!source) {
    showToast(`缺少 ${record.title} 的 bundle`, 'err')
    return
  }
  if (record.mode === 'menu-bar') {
    runMenuBarCommand(plugin, record.command)
    return
  }
  const definitions = record.command.arguments ?? []
  if (values && Object.keys(values).length > 0) {
    const resolved = resolveArguments(record.command, { ...defaultArgumentValues(definitions), ...values })
    if (!resolved.ok) {
      showToast(resolved.error.message, 'err')
      return
    }
    launchCommand(record, plugin, source, resolved.value)
    return
  }
  if (definitions.length > 0) {
    openArgumentForm(record, plugin, source)
    return
  }
  launchCommand(record, plugin, source, {})
}

export function startCommand(row: Extract<Row, { kind: 'command' }>) {
  runCommandAction(row.record.pluginId, row.record.command.name)
}

export function startTrigger(row: Extract<Row, { kind: 'trigger' }>) {
  const source = row.plugin.bundles[row.record.command.name]
  if (!source) {
    showToast(`缺少 ${row.record.title} 的 bundle`, 'err')
    return
  }
  void (async () => {
    let payload: TriggerPayload | null | undefined = row.payload
    if (!payload && row.resolve) payload = await row.resolve()
    if (row.resolve && !payload) return
    launchCommand(row.record, row.plugin, source, {}, payload ?? undefined)
  })()
}

export function runPluginRow(row: Extract<Row, { kind: 'plugin' }>) {
  const first = row.plugin.package.manifest.commands.find((command) => command.mode !== 'service')
  if (!first) return
  runCommandAction(row.plugin.package.manifest.id, first.name)
}

export function setArgumentValue(name: string, value: string | boolean) {
  const form = argumentForm()
  if (!form) return
  argumentForm.set({ ...form, values: { ...form.values, [name]: value }, error: null })
}

export function closeArgumentForm() {
  argumentForm.set(null)
  view.set('launcher')
}

export function submitArgumentForm() {
  const form = argumentForm()
  if (!form) return
  const resolved = resolveArguments(form.record.command, form.values)
  if (!resolved.ok) {
    argumentForm.set({ ...form, error: resolved.error.message })
    return
  }
  argumentForm.set(null)
  view.set('launcher')
  launchCommand(form.record, form.plugin, form.source, resolved.value)
}

export async function openApp(row: { path: string; launch?: string[][] }) {
  suppressFocusRestore()
  try {
    await launchApp({ name: '', path: row.path, icon: null, launch: row.launch })
  } catch (error) {
    allowFocusRestore()
    showToast(`打开失败：${String(error)}`, 'err')
  }
}

async function openFileRow(row: Extract<Row, { kind: 'file' }>) {
  suppressFocusRestore()
  try {
    await launchApp({ name: row.name, path: row.path, icon: null })
    hideLauncher()
  } catch (error) {
    allowFocusRestore()
    showToast(`打开失败：${String(error)}`, 'err')
  }
}

export function clipboardPathText(files: TriggerFile[]): string {
  return files
    .map((file) => file.path)
    .filter((path): path is string => typeof path === 'string' && path.length > 0)
    .join('\n')
}

async function copyClipboardPaths(files: TriggerFile[]) {
  const text = clipboardPathText(files)
  if (!text) return
  try {
    await Clipboard.writeText(text)
    showToast('已复制路径')
    hideLauncher()
  } catch (error) {
    showToast(`复制失败：${String(error)}`, 'err')
  }
}

export function runRow(row: Row | null) {
  if (!row) return
  if (row.kind === 'command') startCommand(row)
  else if (row.kind === 'trigger') startTrigger(row)
  else if (row.kind === 'plugin') runPluginRow(row)
  else if (row.kind === 'clipboard') void copyClipboardPaths(row.files)
  else if (row.kind === 'file') void openFileRow(row)
  else void openApp(row)
}

export function applyPluginEffect(effect: PluginEffect | null) {
  if (!effect) return
  if (!effect.closeLauncher && !effect.paste) {
    if (effect.close) closeRunning()
    return
  }
  closeRunning()
  const permitted = canPaste()
  if (effect.paste && !permitted && shouldNoticePaste()) {
    showToast('需要辅助功能权限才能自动粘贴，内容已复制', 'err')
    void Notifications.show({
      id: 'paste-permission',
      title: '无法自动粘贴',
      body: '内容已复制到剪贴板。在系统设置里授权辅助功能后可直接粘贴回前一个应用。',
    }).catch(() => {})
  }
  hideLauncher()
  if (effect.paste && permitted) {
    setTimeout(() => {
      sendPaste()
    }, 90)
  }
}

export function onMiniResult(data: unknown) {
  const current = running()
  if (!current) return
  const result = data as PluginResult
  const hasResult = result && typeof result === 'object' && 'ok' in result
  const effect = hasResult && result.ok ? parsePluginEffect(result.effect) : null
  if (hasResult) {
    const message = result.ok
      ? (typeof result.value === 'string' ? result.value : '') || current.record.title || '完成'
      : (result.error?.message ?? '命令失败')
    const toastText = effect?.toast?.text ?? message
    const toastTone = effect?.toast?.tone ?? (result.ok ? 'ok' : 'err')
    showToast(toastText, toastTone)
    if (!visible()) {
      void Notifications.show({ id: current.record.id, title: current.record.title, body: toastText }).catch(() => {})
    }
  }
  if (current.noView) closeRunning()
  applyPluginEffect(effect)
}

export const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|svg|heic|avif|jxl|tiff?)$/i

function fileIconName(name: string, isDir: boolean): IconName {
  if (isDir) return 'folder'
  return IMAGE_EXT.test(name) ? 'image' : 'file'
}

function commandGlyph(icon: string) {
  if (!icon.includes('.')) return icon
  const base = icon.slice(icon.lastIndexOf('/') + 1)
  return base.slice(0, 1).toUpperCase()
}
