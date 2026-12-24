import { appInfo, signal, View, platform, network } from 'nsh'
import { Application, Tray, Window, type MenuItem } from 'nsh/desktop'
import { runningPackage, shellInfo } from 'nsh/updater'
import { join } from 'path'
import appIcon from '../../assets/icon.png'
import devIcon from '../../assets/icon-dev.png'
import { mkdir } from 'fs/promises'
import { scanPlugins, type LoadedPlugin } from '../plugins/loader'
import type { CommandRecord } from '../plugins/command-index'
import { parseDuration, DEFAULT_TIMEOUT_MS, resolvePreferences } from '../plugins/runtime'
import { serializeNshCapabilities } from '../plugins/nsh-caps'
import { createScheduler, type Scheduler, type SchedulerTask } from '../plugins/scheduler'
import { clampWidgetRefresh, widgetDimensions } from '../plugins/widgets'
import { parseMenuBarResult } from '../plugins/result'
import type { JsonValue, MenuBarItem, MenuBarResult, PluginInput, PluginResult } from '../plugins/types'
import { triggerList } from '../plugins/types'
import { apps, devPlugins, hideLauncher, issues, log, plugins, pluginsRoot, refs, resetLauncher, running, showLauncher, showToast, updatePhase, updateRelease } from './state'
import { suppressFocusRestore } from './focus'
import { buildConfig, commandRecords, environmentParams, hydrateSecurePreferences, isPluginEnabled, setAppSetting, setPluginEnabled, storedPreferenceValues } from './data'
import { launcherShortcut, syncHotkeys } from './hotkeys'
import { MiniApp } from './native'
import { forwardPluginLog } from './logs'
import { preloadPluginIcons } from './plugin-icons'
import type { MiniRpcHandler } from './host-bridge'
import type { BackgroundRun, PanelEntry, WidgetRecord } from './types'

export let scheduler: Scheduler | null = null
export let backgroundSeq = 0
export const backgroundTimers = new Map<string, ReturnType<typeof setTimeout>>()
export const trayStatus = signal<Record<string, MenuBarResult>>({})
export const backgroundRuns = signal<BackgroundRun[]>([])
export const serviceRuns = signal<{ key: string; plugin: LoadedPlugin; pluginId: string; commandName: string; config: string }[]>([])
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
  syncHotkeys()
}

export async function refreshLaunchAtLogin() {
  if (appInfo().development) return
  try {
    const enabled = await Application.launchAtLogin()
    setAppSetting('launchAtLogin', enabled)
  } catch {}
}

export async function setLaunchAtLoginEnabled(enabled: boolean) {
  try {
    await Application.setLaunchAtLogin(enabled)
    setAppSetting('launchAtLogin', enabled)
    showToast(enabled ? '已开启登录时启动' : '已关闭登录时启动')
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    const friendly = message.includes('ERR_FEATURE_UNAVAILABLE')
      ? '当前环境不支持登录时启动'
      : message.includes('ERR_ACCESS_DENIED')
        ? '没有权限设置登录时启动'
        : `设置登录时启动失败：${message}`
    showToast(friendly, 'err')
    void refreshLaunchAtLogin()
  }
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

export type LaunchBackgroundOptions = {
  timeoutMs?: number
  arguments?: Record<string, string | boolean>
  input?: PluginInput
  launchContext?: Record<string, JsonValue>
  schedule?: string
  launchType?: string
  onDone?: (result: PluginResult) => void
}

export function launchBackground(
  record: CommandRecord,
  plugin: LoadedPlugin,
  source: string,
  options: LaunchBackgroundOptions = {},
) {
  const key = `${record.id}#${++backgroundSeq}`
  const timeoutMs = options.timeoutMs ?? (record.command.timeout ? parseDuration(record.command.timeout) : null) ?? DEFAULT_TIMEOUT_MS
  const events: { name: string; data: JsonValue }[] = [
    { name: 'background', data: options.schedule ? { schedule: options.schedule } : {} },
  ]
  if (options.schedule) events.push({ name: 'schedule', data: { id: options.schedule } })
  const config = buildConfig(plugin, record, source, options.arguments ?? {}, 0, {
    input: options.input,
    launchContext: options.launchContext,
    background: true,
    events,
    launchType: options.launchType ?? 'background',
  })
  let resolveDone!: (result: PluginResult) => void
  const done = new Promise<PluginResult>((resolve) => {
    resolveDone = resolve
  })
  const run: BackgroundRun = {
    key,
    plugin,
    pluginId: plugin.package.manifest.id,
    commandName: record.command.name,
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

export function sendHostEvent(pluginId: string, commandName: string | null, name: string, data: JsonValue = null) {
  const payload = { name, data }
  const current = running()
  if (current && current.record.pluginId === pluginId && (!commandName || current.record.command.name === commandName)) {
    refs.miniRef?.command('event', payload)
  }
  for (const run of backgroundRuns()) {
    if (run.pluginId !== pluginId) continue
    if (commandName && run.commandName !== commandName) continue
    refs.miniRefs[run.key]?.command('event', payload)
  }
  for (const run of serviceRuns()) {
    if (run.pluginId !== pluginId) continue
    if (commandName && run.commandName !== commandName) continue
    refs.miniRefs[`service:${run.key}`]?.command('event', payload)
  }
}

function trayMenuItem(item: MenuBarItem, plugin: LoadedPlugin, record: CommandRecord): MenuItem {
  if ('separator' in item) return { type: 'separator' }
  if ('section' in item) return { label: item.section, disabled: true }
  const entry: Extract<MenuItem, { label?: string }> = {
    label: item.title,
    ...(item.disabled ? { disabled: true } : {}),
    ...(item.checked !== undefined ? { checked: item.checked } : {}),
    ...(item.shortcut ? { shortcut: item.shortcut } : {}),
    onSelect: () => sendHostEvent(plugin.package.manifest.id, record.command.name, 'menu', { id: item.id }),
  }
  if (item.items?.length) entry.submenu = item.items.map((child) => trayMenuItem(child, plugin, record))
  return entry
}

export const trayActions = {
  settings: () => {},
  market: () => {},
  plugins: () => {},
  checkUpdate: () => {},
}

export function refreshTray() {
  const isDev = appInfo().development
  const shell = shellInfo()
  const pkg = runningPackage()
  const version = pkg?.version ?? shell.version ?? ''
  const build = pkg?.build ?? shell.build ?? null
  const release = updateRelease()
  const menu: MenuItem[] = [
    { label: '打开启动器', shortcut: launcherShortcut(), onSelect: () => showLauncher() },
    { type: 'separator' },
    { label: '检查更新…', onSelect: () => trayActions.checkUpdate() },
  ]
  if (updatePhase() === 'available' && release) {
    menu.push({ label: `发现新版本 ${release.version}`, onSelect: () => { resetLauncher(); showLauncher() } })
  }
  menu.push(
    { type: 'separator' },
    { label: '设置…', onSelect: () => trayActions.settings() },
    { label: '插件市场…', onSelect: () => trayActions.market() },
    { label: '插件管理…', onSelect: () => trayActions.plugins() },
  )
  const extra: MenuItem[] = []
  const status = trayStatus()
  const titles: { text: string }[] = []
  let icon: string | typeof appIcon = isDev ? devIcon : appIcon
  let tooltip = isDev ? 'Knock (Dev)' : 'Knock'
  for (const plugin of plugins()) {
    const manifest = plugin.package.manifest
    if (!isPluginEnabled(manifest.id)) continue
    for (const command of manifest.commands) {
      if (command.mode !== 'menu-bar') continue
      const id = `${manifest.id}:${command.name}`
      const state = status[id]
      const record: CommandRecord = {
        id,
        pluginId: manifest.id,
        pluginName: manifest.title,
        title: command.title,
        subtitle: command.subtitle,
        description: command.description,
        icon: command.icon ?? manifest.icon,
        mode: command.mode,
        entry: command.entry,
        keywords: command.keywords ?? [],
        triggers: triggerList(command.trigger),
        command,
      }
      if (state?.title) titles.push({ text: state.title })
      if (state?.icon) icon = state.icon
      if (state?.tooltip) tooltip = state.tooltip
      const label = state?.title || command.title
      if (state?.menu?.length) {
        extra.push({ label, submenu: state.menu.map((item) => trayMenuItem(item, plugin, record)) })
      } else {
        extra.push({ label, onSelect: () => runMenuBarCommand(plugin, command) })
      }
    }
  }
  for (const widget of widgetRecords()) {
    extra.push({ label: `小组件：${widget.title}`, onSelect: () => openWidget(widget) })
  }
  if (extra.length > 0) menu.push({ type: 'separator' }, ...extra)
  menu.push(
    { type: 'separator' },
    { label: version ? `关于 Knock v${version}${build ? ` (${build})` : ''}${isDev ? ' · dev' : ''}` : isDev ? '关于 Knock (dev)' : '关于 Knock', role: 'about' },
    { type: 'separator' },
    { label: '重启 Knock', onSelect: () => Application.restart() },
    { role: 'quit' },
  )
  Tray.set({
    tooltip,
    icon,
    onClick: () => showLauncher(),
    ...(titles.length > 0 ? { title: titles } : {}),
    menu,
  })
}

export function applyMenuBarResult(plugin: LoadedPlugin, record: CommandRecord, result: PluginResult) {
  if (!result.ok) return
  if (result.value === null || result.value === undefined) {
    if (record.id in trayStatus()) {
      const next = { ...trayStatus() }
      delete next[record.id]
      trayStatus.set(next)
      refreshTray()
    }
    return
  }
  const parsed = parseMenuBarResult(result.value)
  if (!parsed) return
  const next = { ...trayStatus() }
  const previous = next[record.id] ?? {}
  const title = parsed.title !== undefined ? parsed.title : previous.title
  let icon = previous.icon
  if (parsed.icon) {
    icon = parsed.icon.startsWith('/') ? parsed.icon : plugin.dir ? join(plugin.dir, parsed.icon) : parsed.icon
  }
  next[record.id] = {
    ...previous,
    ...parsed,
    ...(title !== undefined ? { title } : {}),
    ...(icon ? { icon } : {}),
  }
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
    launchType: 'menu',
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
    if (!isPluginEnabled(manifest.id)) continue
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
          const handle = launchBackground(found.record, plugin, source, {
            timeoutMs,
            schedule: found.record.id,
            launchType: 'background',
          })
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
    if (!isPluginEnabled(plugin.package.manifest.id)) continue
    for (const command of plugin.package.manifest.commands) {
      if (command.mode === 'menu-bar') runMenuBarCommand(plugin, command)
    }
  }
}

export function widgetRecords(): WidgetRecord[] {
  const out: WidgetRecord[] = []
  for (const plugin of plugins()) {
    const manifest = plugin.package.manifest
    if (!isPluginEnabled(manifest.id)) continue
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
  const entryKey = `widget-${widget.name}`
  const assets: Record<string, string> = {}
  if (plugin?.dev) {
    assets.assetsUrl = `${plugin.dev.url}/t/${plugin.dev.token}/r/${plugin.dev.revision}/assets/${entryKey}/`
  } else if (plugin?.packageDir) {
    assets.assetsDir = join(plugin.packageDir, 'assets', entryKey)
  }
  return JSON.stringify({
    source: widget.source,
    caps,
    appId: widget.pluginId,
    pluginDir: plugin?.dir || null,
    nonce: widgetNonces()[widget.id] ?? 0,
    ...assets,
    events: [{ name: 'enter', data: null }],
    params: {
      pluginId: widget.pluginId,
      commandName: `widget:${widget.name}`,
      mode: 'widget',
      arguments: {},
      preferences,
      input: null,
      launchContext: null,
      background: false,
      environment: plugin ? environmentParams(plugin, { background: true, launchType: 'background' }) : null,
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

export function WidgetHost(props: { onRpc?: MiniRpcHandler } = {}) {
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
            <MiniApp
              config={widgetConfigFor(widget())}
              style={{ flex: 1 }}
              ref={(node) => {
                const key = `widget:${widget().id}`
                if (node) refs.miniRefs[key] = node
                else delete refs.miniRefs[key]
              }}
              onLog={(data) => {
                const plugin = plugins().find((item) => item.package.manifest.id === widget().pluginId)
                if (plugin) forwardPluginLog(plugin, `widget:${widget().name}`, data)
              }}
              onRpc={(data) => {
                const plugin = plugins().find((item) => item.package.manifest.id === widget().pluginId)
                if (!plugin) return
                props.onRpc?.(plugin, `widget:${widget().name}`, data, (reply) =>
                  refs.miniRefs[`widget:${widget().id}`]?.command('rpc-reply', reply),
                )
              }}
            />
          </View>
        </Window>
      )}
    </Each>
  )
}

export function startPluginServices() {
  serviceRuns.set([])
  if (!platform.desktop) return
  const runs: { key: string; plugin: LoadedPlugin; pluginId: string; commandName: string; config: string }[] = []
  for (const plugin of plugins()) {
    const manifest = plugin.package.manifest
    if (!isPluginEnabled(manifest.id)) continue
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
        triggers: triggerList(command.trigger),
        command,
      }
      runs.push({
        key: record.id,
        plugin,
        pluginId: manifest.id,
        commandName: command.name,
        config: buildConfig(plugin, record, source, {}, 0, { background: true }),
      })
    }
  }
  serviceRuns.set(runs)
}

let installedPlugins: LoadedPlugin[] = []

export function applyPluginList() {
  const merged = [...installedPlugins]
  for (const plugin of devPlugins()) {
    const index = merged.findIndex((item) => item.package.manifest.id === plugin.package.manifest.id)
    if (index >= 0) merged[index] = plugin
    else merged.push(plugin)
  }
  plugins.set(merged)
  preloadPluginIcons(merged)
  reconcileScheduler()
  refreshTray()
  startMenuBarCommands()
  startPluginServices()
  const current = running()
  if (current) {
    const plugin = merged.find((item) => item.package.manifest.id === current.record.pluginId)
    const enabled = plugin ? isPluginEnabled(plugin.package.manifest.id) : false
    const source = plugin?.bundles[current.record.command.name]
    if (plugin && source && enabled) {
      if (current.plugin !== plugin || current.source !== source) {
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
    } else if (!plugin) {
      refs.miniRef?.command('stop', {})
      refs.miniRef = null
      running.set(null)
      showToast('插件已断开', 'err')
    } else if (!enabled) {
      refs.miniRef?.command('stop', {})
      refs.miniRef = null
      running.set(null)
    }
  }
  const activeWidgets = new Set(widgetRecords().map((widget) => widget.id))
  for (const id of [...openWidgets()]) {
    if (!activeWidgets.has(id)) closeWidget(id)
  }
  if (openWidgets().length > 0) {
    widgetNonces.update((map) => {
      const next = { ...map }
      for (const id of openWidgets()) next[id] = (next[id] ?? 0) + 1
      return next
    })
  }
}

export function setPluginEnabledAndApply(pluginId: string, enabled: boolean) {
  setPluginEnabled(pluginId, enabled)
  applyPluginList()
  const plugin = plugins().find((item) => item.package.manifest.id === pluginId)
  const title = plugin?.package.manifest.title ?? pluginId
  showToast(enabled ? `已启用「${title}」` : `已禁用「${title}」`)
}

export async function loadPlugins() {
  if (pluginsRoot) await mkdir(pluginsRoot, { recursive: true }).catch(() => {})
  const result = await scanPlugins(pluginsRoot)
  installedPlugins = result.plugins
  apps.set(apps())
  issues.set(result.issues.map((item) => `${item.path}：${item.message}`))
  log(`插件 ${result.plugins.length} 个，问题 ${result.issues.length} 条`)
  applyPluginList()
  void hydrateSecurePreferences(result.plugins).catch(() => {})
}
