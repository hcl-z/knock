import { signal, View, platform, network } from 'nsh'
import { Application, GlobalShortcut, Tray, Window, type MenuItem } from 'nsh/desktop'
import { join } from 'path'
import { mkdir } from 'fs/promises'
import { BUILTIN_PACKAGES } from '../../plugins-builtin'
import { scanPlugins, type LoadedPlugin } from '../plugins/loader'
import type { CommandRecord } from '../plugins/command-index'
import { parseDuration, DEFAULT_TIMEOUT_MS, resolvePreferences } from '../plugins/runtime'
import { serializeNshCapabilities } from '../plugins/nsh-caps'
import { createScheduler, type Scheduler, type SchedulerTask } from '../plugins/scheduler'
import { clampWidgetRefresh, widgetDimensions } from '../plugins/widgets'
import type { PluginResult } from '../plugins/types'
import { apps, hideLauncher, issues, log, plugins, pluginsRoot, showLauncher, SHORTCUT } from './state'
import { suppressFocusRestore } from './focus'
import { buildConfig, commandRecords, storedPreferenceValues } from './data'
import { MiniApp } from './native'
import type { BackgroundRun, PanelEntry, WidgetRecord } from './types'

export let scheduler: Scheduler | null = null
export let backgroundSeq = 0
export const backgroundTimers = new Map<string, ReturnType<typeof setTimeout>>()
export const trayStatus = signal<Record<string, { title?: string; icon?: string }>>({})
export const backgroundRuns = signal<BackgroundRun[]>([])
export const serviceRuns = signal<{ key: string; config: string }[]>([])
export const openWidgets = signal<string[]>([])
export const widgetNonces = signal<Record<string, number>>({})
export const widgetTimers = new Map<string, ReturnType<typeof setInterval>>()

export function installShellHooks() {
  Application.setQuitMode('explicit')
  Application.on('quit', () => {
    scheduler?.dispose()
    scheduler = null
    for (const run of [...backgroundRuns()]) {
      completeBackgroundRun(run.key, { ok: false, error: { code: 'cancelled', message: '应用退出' } })
    }
    serviceRuns.set([])
  })
  refreshTray()
  void GlobalShortcut.register(SHORTCUT, () => showLauncher()).then((ok) =>
    log(`快捷键 ${SHORTCUT} ${ok ? '已注册' : '被占用'}`),
  )
}

export function completeBackgroundRun(key: string, result: PluginResult) {
  const timer = backgroundTimers.get(key)
  if (timer !== undefined) {
    clearTimeout(timer)
    backgroundTimers.delete(key)
  }
  const run = backgroundRuns().find((item) => item.key === key)
  if (!run) return
  backgroundRuns.update((list) => list.filter((item) => item.key !== key))
  run.onDone(result)
}

export function launchBackground(
  record: CommandRecord,
  plugin: LoadedPlugin,
  source: string,
  options: { timeoutMs?: number; onDone?: (result: PluginResult) => void } = {},
) {
  const key = `${record.id}#${++backgroundSeq}`
  const timeoutMs = options.timeoutMs ?? (record.command.timeout ? parseDuration(record.command.timeout) : null) ?? DEFAULT_TIMEOUT_MS
  const config = buildConfig(plugin, record, source, {}, 0, undefined, true)
  let resolveDone!: (result: PluginResult) => void
  const done = new Promise<PluginResult>((resolve) => {
    resolveDone = resolve
  })
  const run: BackgroundRun = {
    key,
    config,
    onDone: (result) => {
      options.onDone?.(result)
      resolveDone(result)
    },
  }
  backgroundRuns.update((list) => [...list, run])
  backgroundTimers.set(
    key,
    setTimeout(() => completeBackgroundRun(key, { ok: false, error: { code: 'timeout', message: '命令超时' } }), timeoutMs),
  )
  return {
    done,
    cancel: () => completeBackgroundRun(key, { ok: false, error: { code: 'cancelled', message: '已取消' } }),
  }
}

export function refreshTray() {
  const menu: MenuItem[] = [{ label: '打开启动器', onSelect: () => showLauncher() }, { type: 'separator' }]
  const status = trayStatus()
  const titles: { text: string }[] = []
  let icon: string | undefined
  for (const plugin of plugins()) {
    const manifest = plugin.package.manifest
    for (const command of manifest.commands) {
      if (command.mode !== 'menu-bar') continue
      const id = `${manifest.id}:${command.name}`
      const state = status[id]
      if (state?.title) titles.push({ text: state.title })
      if (state?.icon) icon = state.icon
      menu.push({ label: state?.title || command.title, onSelect: () => runMenuBarCommand(plugin, command) })
    }
  }
  for (const widget of widgetRecords()) {
    menu.push({ label: `小组件：${widget.title}`, onSelect: () => openWidget(widget) })
  }
  menu.push({ type: 'separator' }, { role: 'quit' })
  Tray.set({
    tooltip: 'NSH Launcher',
    onClick: () => showLauncher(),
    ...(titles.length > 0 ? { title: titles } : {}),
    ...(icon ? { icon } : {}),
    menu,
  })
}

export function applyMenuBarResult(plugin: LoadedPlugin, record: CommandRecord, result: PluginResult) {
  if (!result.ok || typeof result.value !== 'object' || result.value === null) return
  const value = result.value as { title?: unknown; icon?: unknown }
  const next = { ...trayStatus() }
  const previous = next[record.id] ?? {}
  const title = typeof value.title === 'string' ? value.title : previous.title
  let icon = previous.icon
  if (typeof value.icon === 'string' && value.icon) {
    icon = value.icon.startsWith('/') ? value.icon : plugin.dir ? join(plugin.dir, value.icon) : value.icon
  }
  next[record.id] = { title, icon }
  trayStatus.set(next)
  refreshTray()
}

export function runMenuBarCommand(plugin: LoadedPlugin, command: CommandRecord['command']) {
  const found = commandRecords().find(
    (item) => item.record.pluginId === plugin.package.manifest.id && item.record.command.name === command.name,
  )
  if (!found) return
  const source = plugin.bundles[command.name]
  if (!source) return
  const handle = launchBackground(found.record, plugin, source, {
    onDone: (result) => applyMenuBarResult(plugin, found.record, result),
  })
  void handle.done
}

export function reconcileScheduler() {
  scheduler?.dispose()
  scheduler = null
  if (!platform.desktop) return
  const tasks: SchedulerTask[] = []
  for (const plugin of plugins()) {
    const manifest = plugin.package.manifest
    for (const command of manifest.commands) {
      if (!command.schedule) continue
      if (command.mode !== 'no-view' && command.mode !== 'menu-bar') continue
      const found = commandRecords().find(
        (item) => item.record.pluginId === manifest.id && item.record.command.name === command.name,
      )
      if (!found) continue
      const source = plugin.bundles[command.name]
      if (!source) continue
      const intervalMs = parseDuration(command.schedule.interval)
      if (!intervalMs) continue
      const timeoutMs = (command.timeout ? parseDuration(command.timeout) : null) ?? DEFAULT_TIMEOUT_MS
      const needsNetwork = (manifest.capabilities.network?.hosts.length ?? 0) > 0
      let current: { cancel: () => void } | null = null
      tasks.push({
        id: found.record.id,
        intervalMs,
        timeoutMs,
        concurrency: command.schedule.concurrency ?? 'drop',
        maxFailures: 3,
        canRun: () => {
          if (needsNetwork) {
            const state = network()
            if (!state.online || state.constrained || state.expensive) return false
          }
          return true
        },
        cancel: () => {
          current?.cancel()
          current = null
        },
        run: async () => {
          const handle = launchBackground(found.record, plugin, source, { timeoutMs })
          current = handle
          const result = await handle.done
          current = null
          return { ok: result.ok }
        },
      })
    }
  }
  if (tasks.length === 0) return
  scheduler = createScheduler(tasks)
  scheduler.start()
}

export function startMenuBarCommands() {
  if (!platform.desktop) return
  for (const plugin of plugins()) {
    for (const command of plugin.package.manifest.commands) {
      if (command.mode === 'menu-bar') runMenuBarCommand(plugin, command)
    }
  }
}

export function widgetRecords(): WidgetRecord[] {
  const out: WidgetRecord[] = []
  for (const plugin of plugins()) {
    const manifest = plugin.package.manifest
    for (const widget of manifest.widgets ?? []) {
      const source = plugin.bundles[`widget:${widget.name}`]
      if (!source) continue
      const refresh = widget.refresh ? (parseDuration(widget.refresh) ?? 300_000) : 300_000
      out.push({
        id: `widget:${manifest.id}:${widget.name}`,
        pluginId: manifest.id,
        pluginName: manifest.title,
        name: widget.name,
        title: widget.title,
        sizes: widget.sizes,
        refreshMs: clampWidgetRefresh(refresh),
        source,
      })
    }
  }
  return out
}

export function widgetConfigFor(widget: WidgetRecord): string {
  const plugin = plugins().find((item) => item.package.manifest.id === widget.pluginId)
  const manifest = plugin?.package.manifest
  const preferences =
    plugin && manifest
      ? resolvePreferences(manifest, { preferences: [] }, storedPreferenceValues(plugin, `widget:${widget.name}`))
      : {}
  const caps = manifest ? serializeNshCapabilities(manifest.capabilities, { mode: 'widget' }) : '{}'
  return JSON.stringify({
    source: widget.source,
    caps,
    appId: widget.pluginId,
    pluginDir: plugin?.dir || null,
    nonce: widgetNonces()[widget.id] ?? 0,
    params: {
      pluginId: widget.pluginId,
      commandName: `widget:${widget.name}`,
      mode: 'widget',
      arguments: {},
      preferences,
      trigger: null,
      background: false,
    },
  })
}

export function openWidget(widget: WidgetRecord) {
  if (!openWidgets().includes(widget.id)) {
    openWidgets.update((list) => [...list, widget.id])
    widgetNonces.update((map) => ({ ...map, [widget.id]: (map[widget.id] ?? 0) + 1 }))
    widgetTimers.set(
      widget.id,
      setInterval(() => {
        if (!openWidgets().includes(widget.id)) return
        widgetNonces.update((map) => ({ ...map, [widget.id]: (map[widget.id] ?? 0) + 1 }))
      }, widget.refreshMs),
    )
  }
  suppressFocusRestore()
  hideLauncher()
}

export function closeWidget(id: string) {
  openWidgets.update((list) => list.filter((item) => item !== id))
  const timer = widgetTimers.get(id)
  if (timer !== undefined) {
    clearInterval(timer)
    widgetTimers.delete(id)
  }
}

export function widgetEntries(plugin: LoadedPlugin): PanelEntry[] {
  const entries: PanelEntry[] = []
  for (const widget of widgetRecords()) {
    if (widget.pluginId !== plugin.package.manifest.id) continue
    entries.push({ title: `打开小组件：${widget.title}`, run: () => openWidget(widget) })
  }
  return entries
}

export function WidgetHost() {
  return (
    <Each of={widgetRecords()} key={(widget) => widget.id}>
      {(widget) => (
        <Window
          id={widget().id}
          kind="panel"
          title={widget().title}
          open={openWidgets().includes(widget().id)}
          onOpenChange={({ open }) => {
            if (!open) closeWidget(widget().id)
          }}
          defaultSize={widgetDimensions(widget().sizes)}
          resizable={false}
        >
          <View style={{ flex: 1 }}>
            <MiniApp config={widgetConfigFor(widget())} style={{ flex: 1 }} />
          </View>
        </Window>
      )}
    </Each>
  )
}

export function startPluginServices() {
  serviceRuns.set([])
  if (!platform.desktop) return
  const runs: { key: string; config: string }[] = []
  for (const plugin of plugins()) {
    const manifest = plugin.package.manifest
    for (const command of manifest.commands) {
      if (command.mode !== 'service') continue
      const source = plugin.bundles[command.name]
      if (!source) continue
      const record: CommandRecord = {
        id: `${manifest.id}:${command.name}`,
        pluginId: manifest.id,
        pluginName: manifest.title,
        title: command.title,
        subtitle: command.subtitle,
        description: command.description,
        icon: command.icon ?? manifest.icon,
        mode: command.mode,
        entry: command.entry,
        keywords: command.keywords ?? [],
        triggers: command.triggers ?? [],
        command,
      }
      runs.push({ key: record.id, config: buildConfig(plugin, record, source, {}, 0, undefined, true) })
    }
  }
  serviceRuns.set(runs)
}

export async function loadPlugins() {
  const builtin = BUILTIN_PACKAGES.map((item) => ({
    package: {
      manifest: item.manifest,
      manifestPath: `builtin:${item.manifest.id}`,
      source: 'builtin' as const,
      builtin: true,
      installedAt: 0,
    },
    dir: '',
    bundles: item.bundles,
  }))
  if (pluginsRoot) await mkdir(pluginsRoot, { recursive: true }).catch(() => {})
  const result = await scanPlugins(pluginsRoot, { builtin })
  plugins.set(result.plugins)
  apps.set(apps())
  issues.set(result.issues.map((item) => `${item.path}：${item.message}`))
  log(`插件 ${result.plugins.length} 个，问题 ${result.issues.length} 条`)
  reconcileScheduler()
  refreshTray()
  startMenuBarCommands()
  startPluginServices()
}
