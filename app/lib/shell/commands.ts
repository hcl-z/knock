import { Clipboard, Notifications } from 'nsh'
import { writeFile } from 'fs/promises'
import { matchCommands, matchPlugins, type CommandRecord } from '../plugins/command-index'
import { matchEntries } from '../plugins/match'
import type { LoadedPlugin } from '../plugins/loader'
import { resolveArguments, parseDuration, DEFAULT_TIMEOUT_MS } from '../plugins/runtime'
import { recordUsage, serializeUsage } from '../plugins/usage'
import {
  fileTriggerInput,
  imageTriggerInput,
  matchFileTriggers,
  matchImageTriggers,
  matchTextTriggers,
  matchWindowTriggers,
  textTriggerInput,
} from '../plugins/triggers'
import { permissionsForManifest } from '../plugins/capabilities'
import { parsePluginEffect } from '../plugins/result'
import type {
  ImageInput,
  JsonValue,
  PluginEffect,
  PluginInput,
  PluginResult,
  TriggerFile,
} from '../plugins/types'
import { launchApp, type AppEntry } from '../apps'
import { iconNameOf, type IconName } from '../icons'
import {
  actionsOpen,
  appSettings,
  apps,
  argumentForm,
  clipboardFiles,
  commandSubtitles,
  droppedFiles,
  frontWindow,
  hideLauncher,
  log,
  pastedImage,
  plugins,
  query,
  refs,
  running,
  selected,
  showLauncher,
  showToast,
  suggestions,
  usage,
  usageFile,
  view,
  visible,
} from './state'
import { folderName, shortenHome } from './paths'
import { allowFocusRestore, canPaste, sendPaste, shouldNoticePaste, suppressFocusRestore } from './focus'
import { buildConfig, commandRecords, defaultArgumentValues, storedPreferenceValues } from './data'
import { launchBackground, runMenuBarCommand } from './background'
import { openSettings } from './settings'
import { fileHits, fileHitsQuery } from './files'
import type { ListItem, Row, Section, RunningCommand } from './types'

function appKey(app: AppEntry): string {
  return `app:${app.id ?? app.path}`
}

export async function clipboardImageInput(): Promise<ImageInput | null> {
  try {
    const image = await Clipboard.readImage()
    if (!image) {
      showToast('剪贴板没有图片', 'err')
      return null
    }
    const match = /^data:([^;,]+)/.exec(image.url)
    return imageTriggerInput({ url: image.url, type: match?.[1] ?? 'image/png' })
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

function triggerLabel(command: CommandRecord, label: string | undefined): string {
  return label ?? command.title
}

export function sections(): Section[] {
  const text = query().trim()
  const all = commandRecords()
  const windowInput = frontWindow()
  const records = all.map((item) => item.record)
  const byPlugin = new Map(plugins().map((plugin) => [plugin.package.manifest.id, plugin]))
  const out: Section[] = []

  const files = droppedFiles()
  if (files.length > 0) {
    const rows: Row[] = matchFileTriggers(records, files).flatMap(({ command, trigger }) => {
      const plugin = byPlugin.get(command.pluginId)
      if (!plugin) return []
      return [
        {
          kind: 'trigger' as const,
          key: `file:${command.id}`,
          record: command,
          plugin,
          label: triggerLabel(command, trigger.label),
          detail: `文件：${files.map((file) => file.name).join('、')}`,
          score: 0,
          input: fileTriggerInput(files),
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
          label: triggerLabel(command, trigger.label),
          detail: `图片：${imageFile.name}`,
          score: 0,
          input: imageTriggerInput({ path: imageFile.path, type: imageFile.type }),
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
        label: triggerLabel(command, trigger.label),
        detail: `文件：${names}`,
        score: 0,
        input: fileTriggerInput(clipboard),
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
          label: triggerLabel(command, trigger.label),
          detail: `图片：${imageFile.name}`,
          score: 0,
          input: imageTriggerInput({ path: imageFile.path, type: imageFile.type }),
        })
      }
    }
    out.push({ title: '剪贴板文件', rows })
  }

  if (!text && files.length === 0 && windowInput) {
    const windowRows: Row[] = matchWindowTriggers(records, windowInput).flatMap(
      ({ command, trigger }) => {
        const plugin = byPlugin.get(command.pluginId)
        if (!plugin) return []
        const title = windowInput.title ? ` · ${windowInput.title}` : ''
        return [
          {
            kind: 'trigger' as const,
            key: `window:${command.id}`,
            record: command,
            plugin,
            label: triggerLabel(command, trigger.label),
            detail: `窗口：${windowInput.application}${title}`,
            score: 0,
            input: windowInput,
          },
        ]
      },
    )
    if (windowRows.length > 0) out.push({ title: '窗口触发', rows: windowRows })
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
          label: triggerLabel(command, trigger.label),
          detail: `文本：${query().slice(0, 30)}`,
          score: 0,
          input: textTriggerInput(query()),
        },
      ]
    })
    if (textRows.length > 0) out.push({ title: '文本触发', rows: textRows })
  }

  const imageInput = pastedImage()
  if (!text && (imageInput || suggestions().items.length > 0)) {
    const imageRows: Row[] = matchImageTriggers(records).flatMap(({ command, trigger }): Row[] => {
      const plugin = byPlugin.get(command.pluginId)
      if (!plugin) return []
      if (imageInput) {
        return [
          {
            kind: 'trigger' as const,
            key: `clipboard-image:${command.id}`,
            record: command,
            plugin,
            label: triggerLabel(command, trigger.label),
            detail: '粘贴的图片',
            score: 0,
            input: imageInput,
          },
        ]
      }
      return [
        {
          kind: 'trigger' as const,
          key: `clipboard-image:${command.id}`,
          record: command,
          plugin,
          label: triggerLabel(command, trigger.label),
          detail: '剪贴板图片',
          score: 0,
          resolve: clipboardImageInput,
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

function commandSubtitle(record: CommandRecord): string | undefined {
  const overrides = commandSubtitles()
  if (record.id in overrides) return overrides[record.id] ?? undefined
  return record.subtitle ?? record.description
}

const PERMISSION_LABEL_LIMIT = 3

function permissionLabel(manifest: Parameters<typeof permissionsForManifest>[0]): string {
  const labels = permissionsForManifest(manifest).capabilities.map((item) => item.label)
  if (labels.length <= PERMISSION_LABEL_LIMIT) return labels.join('、')
  return `${labels.slice(0, PERMISSION_LABEL_LIMIT).join('、')} 等 ${labels.length} 项`
}

function sourceLabel(name: string, plugin: LoadedPlugin): string {
  return plugin.dev ? `${name} · 开发中` : name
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
        title = row.kind === 'trigger' ? row.label : row.record.title
        subtitle = row.kind === 'trigger' ? (row.detail ?? commandSubtitle(row.record)) : commandSubtitle(row.record)
        source = sourceLabel(row.record.pluginName, row.plugin)
        iconName = iconNameOf(row.record.icon)
        glyph = iconName ? '' : commandGlyph(row.record.icon)
        permissions = appSettings().showPermissions ? permissionLabel(row.plugin.package.manifest) : ''
      } else if (row.kind === 'plugin') {
        const manifest = row.plugin.package.manifest
        title = manifest.title
        subtitle = manifest.description
        source = row.plugin.dev ? '插件 · 开发中' : '插件'
        iconName = iconNameOf(manifest.icon)
        glyph = iconName ? '' : commandGlyph(manifest.icon)
        permissions = appSettings().showPermissions ? permissionLabel(manifest) : ''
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
        source = folderName(row.path)
        iconImage = row.icon
        glyph = row.name.slice(0, 1).toUpperCase()
      }      out.push({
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

export type LaunchCommandOptions = {
  input?: PluginInput
  launchContext?: Record<string, JsonValue>
  launchType?: string
}

export function launchCommand(
  record: CommandRecord,
  plugin: LoadedPlugin,
  source: string,
  arguments_: Record<string, string | boolean>,
  options: LaunchCommandOptions = {},
) {
  closeRunning()
  const noView = record.mode === 'no-view' || record.mode === 'menu-bar'
  const timeoutMs = (record.command.timeout ? parseDuration(record.command.timeout) : null) ?? DEFAULT_TIMEOUT_MS
  const { input, launchContext, launchType } = options
  running.set({
    record,
    plugin,
    source,
    arguments: arguments_,
    input,
    launchContext,
    nonce: 0,
    config: buildConfig(plugin, record, source, arguments_, 0, { input, launchContext, launchType }),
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
    config: buildConfig(current.plugin, current.record, current.source, current.arguments, nonce, {
      input: current.input,
      launchContext: current.launchContext,
    }),
  })
}

export function reloadRunning(plugin: LoadedPlugin, source: string) {
  const current = running()
  if (!current || current.record.pluginId !== plugin.package.manifest.id) return
  const nonce = current.nonce + 1
  running.set({
    ...current,
    plugin,
    source,
    nonce,
    config: buildConfig(plugin, current.record, source, current.arguments, nonce, {
      input: current.input,
      launchContext: current.launchContext,
    }),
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

export type RunCommandOptions = {
  input?: PluginInput
  launchContext?: Record<string, JsonValue>
  background?: boolean
  direct?: boolean
  launchType?: string
}

export function runCommandAction(
  pluginId: string,
  commandName: string,
  values?: Record<string, string | boolean>,
  options: RunCommandOptions = {},
) {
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
  const hasValues = values !== undefined && Object.keys(values).length > 0
  if (hasValues || options.direct || options.background) {
    const resolved = resolveArguments(record.command, { ...defaultArgumentValues(definitions), ...(values ?? {}) })
    if (!resolved.ok) {
      showToast(resolved.error.message, 'err')
      return
    }
    if (options.background) {
      const handle = launchBackground(record, plugin, source, {
        arguments: resolved.value,
        input: options.input,
        launchContext: options.launchContext,
        launchType: options.launchType ?? 'background',
        onDone: (result) => {
          if (result.ok) showToast(typeof result.value === 'string' ? result.value : record.title)
          else showToast(result.error.message, 'err')
        },
      })
      void handle.done
      return
    }
    launchCommand(record, plugin, source, resolved.value, {
      input: options.input,
      launchContext: options.launchContext,
      launchType: options.launchType,
    })
    return
  }
  if (definitions.length > 0) {
    openArgumentForm(record, plugin, source)
    return
  }
  launchCommand(record, plugin, source, {}, {
    input: options.input,
    launchContext: options.launchContext,
    launchType: options.launchType,
  })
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
    let input: PluginInput | null | undefined = row.input
    if (input === undefined && row.resolve) input = await row.resolve()
    if (row.resolve && !input) return
    launchCommand(row.record, row.plugin, source, {}, { input: input ?? undefined, launchType: 'trigger' })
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

export function applyPluginEffect(effect: PluginEffect | null, current?: RunningCommand | null) {
  if (!effect) return
  const active = current ?? running()
  if (effect.metadata && active) {
    const next = { ...commandSubtitles() }
    if (effect.metadata.subtitle === null) next[active.record.id] = null
    else if (effect.metadata.subtitle !== undefined) next[active.record.id] = effect.metadata.subtitle
    commandSubtitles.set(next)
  }
  if (effect.notify) {
    void Notifications.show({
      id: effect.notify.id ?? active?.record.id ?? 'knock-notify',
      title: effect.notify.title,
      body: effect.notify.body ?? '',
    }).catch(() => {})
  }
  if (effect.hud) {
    const text = effect.hud.message ? `${effect.hud.title} · ${effect.hud.message}` : effect.hud.title
    if (visible()) {
      showToast(text)
      hideLauncher()
    } else {
      void Notifications.show({
        id: active?.record.id ?? 'knock-hud',
        title: effect.hud.title,
        body: effect.hud.message ?? '',
      }).catch(() => {})
    }
  }
  if (effect.openSettings) {
    closeRunning()
    const plugin = active?.plugin ?? plugins().find((item) => item.package.manifest.id === active?.record.pluginId)
    if (plugin) openSettings(plugin)
    return
  }
  if (effect.run) {
    const targetPluginId = effect.run.pluginId ?? active?.record.pluginId
    closeRunning()
    if (!targetPluginId) return
    runCommandAction(targetPluginId, effect.run.command, effect.run.arguments, {
      launchContext: effect.run.context,
      background: effect.run.background,
      direct: true,
      launchType: 'run',
    })
    return
  }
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
  if (hasResult && !effect?.hud) {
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
  applyPluginEffect(effect, current)
}

export function parseDeeplink(url: string): {
  pluginId: string
  command: string
  arguments?: Record<string, string | boolean>
} | null {
  const match = /^knock:\/\/run\/([^/?#]+)\/([^/?#]+)(?:\?(.*))?$/i.exec(url)
  if (!match) return null
  let args: Record<string, string | boolean> | undefined
  if (match[3]) {
    const query = new URLSearchParams(match[3])
    const raw = query.get('arguments')
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as unknown
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
        const values: Record<string, string | boolean> = {}
        for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
          if (typeof value === 'string' || typeof value === 'boolean') values[key] = value
        }
        args = values
      } catch {
        return null
      }
    }
  }
  try {
    return { pluginId: decodeURIComponent(match[1]), command: decodeURIComponent(match[2]), ...(args ? { arguments: args } : {}) }
  } catch {
    return null
  }
}

export function handleDeeplink(url: string) {
  const parsed = parseDeeplink(url)
  if (!parsed) {
    showToast('无法识别的链接', 'err')
    return
  }
  if (!findCommand(parsed.pluginId, parsed.command)) {
    showToast(`找不到命令 ${parsed.pluginId}:${parsed.command}`, 'err')
    return
  }
  showLauncher()
  runCommandAction(parsed.pluginId, parsed.command, parsed.arguments, { direct: true, launchType: 'deeplink' })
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
