import { Clipboard, openUrl } from 'nsh'
import { openPath, revealPath } from 'nsh/desktop'
import { permissionsForManifest } from '../plugins/capabilities'
import type { Action } from '../plugins/types'
import type { LoadedPlugin } from '../plugins/loader'
import { actionsOpen, appSettings, argumentForm, confirmation, dockOpen, marketSelected, panelSections, plugins, running, settingsPage, showToast, view } from './state'
import {
  clipboardPathText,
  closeRunning,
  currentRow,
  findCommand,
  openArgumentForm,
  refreshRunning,
  runCommandAction,
} from './commands'
import { applyPluginList, loadPlugins, refreshLaunchAtLogin, widgetEntries } from './background'
import { openGeneralSettings, openSettings, saveSettings, settingsScopes } from './settings'
import { installFromFolder, installFromZip, rollbackPlugin, uninstall } from './install'
import { MARKET_ACTION_LABELS, installMarketPlugin, loadMarketIndex, openMarket, openMarketDetail, selectedMarketEntry, selectedMarketPlan } from './market'
import { openPluginCenter, pluginCenterDisconnect, pluginCenterReload, pluginCenterRollback, pluginCenterSettings, pluginCenterUninstall, selectedPlugin } from './plugin-center'
import { disconnectDevPlugin } from './dev'
import { refreshFilesIndex } from './files'
import { viewActionPanelSections } from './view-bars'
import { checkForUpdates } from './updates'
import { resetAppSettings, setAppSetting, setPluginEnabled } from './data'
import type { IconName } from '../icons'
import type { DockItem, PanelEntry, PanelSection, RunningCommand } from './types'

export function requestConfirm(title: string, message: string, onConfirm: () => void, confirmLabel = '确认') {
  actionsOpen.set(false)
  confirmation.set({ title, message, confirmLabel, onConfirm })
}

export function closeConfirm() {
  confirmation.set(null)
}

export function acceptConfirm() {
  const dialog = confirmation()
  confirmation.set(null)
  dialog?.onConfirm()
}

export function performAction(action: Action) {
  if (action.type === 'confirm') {
    requestConfirm(action.title, action.message, () => performAction(action.action))
    return
  }
  if (action.type === 'open-url') {
    void openUrl(action.url)
      .then((result) => {
        if (!result.opened) showToast('没有应用能打开这个链接', 'err')
      })
      .catch((error) => showToast(`打开失败：${String(error)}`, 'err'))
    return
  }
  if (action.type === 'open-path') {
    void openPath(action.path).catch((error) => showToast(`打开失败：${String(error)}`, 'err'))
    return
  }
  if (action.type === 'reveal') {
    void revealPath(action.path).catch((error) => showToast(`无法在 Finder 中显示：${String(error)}`, 'err'))
    return
  }
  if (action.type === 'copy') {
    void Clipboard.writeText(action.value)
      .then(() => showToast('已复制'))
      .catch((error) => showToast(`复制失败：${String(error)}`, 'err'))
    return
  }
  if (action.type === 'run') {
    runCommandAction(action.plugin, action.command, action.arguments)
    return
  }
  if (action.type === 'navigate') {
    if (running()) closeRunning()
    if (action.page === 'settings') {
      const plugin = plugins().find((item) => item.package.manifest.id === action.plugin)
      if (plugin) openSettings(plugin)
      return
    }
    const found = action.command ? findCommand(action.plugin, action.command) : null
    if (!found) {
      showToast('找不到命令', 'err')
      return
    }
    const source = found.plugin.bundles[found.record.command.name]
    if (!source) {
      showToast(`缺少 ${found.record.title} 的 bundle`, 'err')
      return
    }
    openArgumentForm(found.record, found.plugin, source)
    return
  }
  if (action.type === 'refresh') {
    if (running()) {
      refreshRunning()
      return
    }
    void loadPlugins()
  }
}

export function entryFromAction(action: Action): PanelEntry {
  if (action.type === 'confirm') {
    return {
      title: action.title,
      shortcut: action.shortcut,
      run: () => performAction(action),
    }
  }
  return { title: action.title, shortcut: action.shortcut, run: () => performAction(action) }
}

function themeToggleEntry(): PanelEntry {
  const dark = appSettings().theme === 'dark'
  return {
    title: dark ? '切换为浅色外观' : '切换为深色外观',
    icon: dark ? 'sun' : 'moon',
    run: () => {
      const next = dark ? 'light' : 'dark'
      setAppSetting('theme', next)
      showToast(next === 'dark' ? '已切换为深色外观' : '已切换为浅色外观')
    },
  }
}

function navEntries(): PanelEntry[] {
  return [
    { title: '设置', keys: ['⌘', ','], shortcut: 'mod+,', icon: 'settings', run: () => openGeneralSettings() },
    { title: '插件市场', keys: ['⌘', 'P'], shortcut: 'mod+p', icon: 'puzzle', run: () => openMarket() },
    themeToggleEntry(),
  ]
}

function copyText(value: string, message: string) {
  void Clipboard.writeText(value)
    .then(() => showToast(message))
    .catch((error) => showToast(`复制失败：${String(error)}`, 'err'))
}

function openPluginDetail(plugin: LoadedPlugin) {
  openMarketDetail(plugin.package.manifest.id)
}

export function launcherPanelSections(): PanelSection[] {
  const row = currentRow()
  const primary: PanelEntry[] = []
  const extra: PanelEntry[] = []
  const entryFrom = (action: Action, icon?: IconName): PanelEntry => ({ ...entryFromAction(action), icon })

  if (row && (row.kind === 'command' || row.kind === 'trigger')) {
    const manifest = row.plugin.package.manifest
    primary.push({
      title: '运行命令',
      keys: ['↵'],
      icon: 'play',
      run: () => runCommandAction(manifest.id, row.record.command.name),
    })
    primary.push({
      title: '查看插件详情',
      keys: ['⌘', 'I'],
      icon: 'eye',
      run: () => openPluginDetail(row.plugin),
    })
    primary.push({
      title: '复制命令名称',
      keys: ['⌘', '⇧', 'C'],
      shortcut: 'mod+shift+c',
      icon: 'copy',
      run: () => copyText(row.record.title, '已复制命令名称'),
    })
    primary.push({
      title: `禁用「${manifest.title}」`,
      keys: ['⌘', '⇧', 'D'],
      icon: 'power-off',
      danger: true,
      run: () => {
        setPluginEnabled(manifest.id, false)
        showToast(`已禁用「${manifest.title}」`)
      },
    })

    if ((row.record.command.arguments ?? []).length > 0) {
      extra.push(
        entryFrom(
          {
            type: 'navigate',
            title: '填写参数…',
            page: 'arguments',
            plugin: manifest.id,
            command: row.record.command.name,
          },
          'sliders-horizontal',
        ),
      )
    }
    if (settingsScopes(row.plugin).length > 0) {
      extra.push(
        entryFrom(
          {
            type: 'navigate',
            title: '插件设置…',
            page: 'settings',
            plugin: manifest.id,
            shortcut: 'mod+,',
          },
          'settings',
        ),
      )
    }
    extra.push({
      title: '复制命令 ID',
      shortcut: 'mod+shift+c',
      icon: 'copy',
      run: () => copyText(row.record.id, '已复制'),
    })
    extra.push(...widgetEntries(row.plugin).map((entry) => ({ ...entry, icon: 'puzzle' as IconName })))
    if (row.plugin.dev) {
      extra.push({
        title: '断开开发连接',
        icon: 'power-off',
        run: () =>
          requestConfirm(
            '断开开发连接',
            `断开「${manifest.title}」的本地开发连接？保存源码后会自动重连。`,
            () => disconnectDevPlugin(manifest.id),
            '断开',
          ),
      })
    } else {
      extra.push({ title: '回滚到上一版本', icon: 'rotate-ccw', run: () => void rollbackPlugin(row.plugin) })
      extra.push({
        title: '卸载插件',
        icon: 'trash',
        danger: true,
        run: () =>
          requestConfirm(
            '卸载插件',
            `确定卸载「${manifest.title}」？它的命令、设置和偏好都会移除。`,
            () => void uninstall(row),
            '卸载',
          ),
      })
    }
  } else if (row?.kind === 'plugin') {
    const manifest = row.plugin.package.manifest
    const first = manifest.commands[0]
    if (first) {
      primary.push({
        title: '运行命令',
        keys: ['↵'],
        icon: 'play',
        run: () => runCommandAction(manifest.id, first.name),
      })
    }
    primary.push({ title: '查看插件详情', keys: ['⌘', 'I'], icon: 'eye', run: () => openPluginDetail(row.plugin) })
    primary.push({
      title: '复制命令名称',
      keys: ['⌘', '⇧', 'C'],
      shortcut: 'mod+shift+c',
      icon: 'copy',
      run: () => copyText(manifest.title, '已复制命令名称'),
    })
    primary.push({
      title: `禁用「${manifest.title}」`,
      keys: ['⌘', '⇧', 'D'],
      icon: 'power-off',
      danger: true,
      run: () => {
        setPluginEnabled(manifest.id, false)
        showToast(`已禁用「${manifest.title}」`)
      },
    })
    if (settingsScopes(row.plugin).length > 0) {
      extra.push(
        entryFrom(
          { type: 'navigate', title: '插件设置…', page: 'settings', plugin: manifest.id, shortcut: 'mod+,' },
          'settings',
        ),
      )
    }
    extra.push({
      title: '复制插件 ID',
      shortcut: 'mod+shift+c',
      icon: 'copy',
      run: () => copyText(manifest.id, '已复制'),
    })
    extra.push(...widgetEntries(row.plugin).map((entry) => ({ ...entry, icon: 'puzzle' as IconName })))
    if (row.plugin.dev) {
      extra.push({
        title: '断开开发连接',
        icon: 'power-off',
        run: () =>
          requestConfirm(
            '断开开发连接',
            `断开「${manifest.title}」的本地开发连接？保存源码后会自动重连。`,
            () => disconnectDevPlugin(manifest.id),
            '断开',
          ),
      })
    } else {
      extra.push({ title: '回滚到上一版本', icon: 'rotate-ccw', run: () => void rollbackPlugin(row.plugin) })
      extra.push({
        title: '卸载插件',
        icon: 'trash',
        danger: true,
        run: () =>
          requestConfirm(
            '卸载插件',
            `确定卸载「${manifest.title}」？它的命令、设置和偏好都会移除。`,
            () => void uninstall({ plugin: row.plugin }),
            '卸载',
          ),
      })
    }
  } else if (row?.kind === 'clipboard') {
    const paths = clipboardPathText(row.files)
    if (paths) primary.push({ title: '复制路径', icon: 'copy', shortcut: 'mod+shift+c', run: () => copyText(paths, '已复制路径') })
    const first = row.files.find((file) => typeof file.path === 'string')
    if (first?.path) {
      primary.push(entryFrom({ type: 'reveal', title: '在 Finder 中显示', path: first.path, shortcut: 'mod+shift+f' }, 'folder'))
    }
  } else if (row?.kind === 'file') {
    primary.push(entryFrom({ type: 'open-path', title: '打开', path: row.path }, 'external-link'))
    primary.push(entryFrom({ type: 'reveal', title: '在 Finder 中显示', path: row.path, shortcut: 'mod+shift+f' }, 'folder'))
    primary.push(entryFrom({ type: 'copy', title: '复制路径', value: row.path, shortcut: 'mod+shift+c' }, 'copy'))
  } else if (row?.kind === 'app') {
    primary.push(entryFrom({ type: 'open-path', title: '打开', path: row.path }, 'external-link'))
    primary.push(entryFrom({ type: 'reveal', title: '在 Finder 中显示', path: row.path, shortcut: 'mod+shift+f' }, 'folder'))
    primary.push(entryFrom({ type: 'copy', title: '复制路径', value: row.path, shortcut: 'mod+shift+c' }, 'copy'))
  }
  return [
    {
      title: null,
      entries: [
        ...primary,
        ...navEntries(),
        ...extra,
        { title: '插件管理', icon: 'puzzle', run: () => openPluginCenter() },
        { title: '安装插件目录', icon: 'folder', run: () => void installFromFolder() },
        { title: '从 zip 安装插件', icon: 'download', run: () => void installFromZip() },
        { title: '重载插件', icon: 'refresh-cw', shortcut: 'mod+shift+r', run: () => void loadPlugins() },
        { title: '重建文件索引', icon: 'file-search', run: () => refreshFilesIndex() },
        { title: '检查更新', icon: 'arrow-up', run: () => void checkForUpdates(true) },
      ],
    },
  ]
}

export function launcherDockItems(): DockItem[] {
  return [
    { key: 'market', title: '插件市场', icon: 'store', run: () => openMarket() },
    { key: 'plugins', title: '插件管理', icon: 'puzzle', run: () => openPluginCenter() },
    { key: 'settings', title: '设置', icon: 'settings', run: () => openGeneralSettings() },
  ]
}

export function commandPanelSections(current: RunningCommand): PanelSection[] {
  const entries: PanelEntry[] = [
    entryFromAction({ type: 'refresh', title: '刷新', shortcut: 'mod+shift+r' }),
  ]
  if (settingsScopes(current.plugin).length > 0) {
    entries.push(
      entryFromAction({
        type: 'navigate',
        title: '插件设置…',
        page: 'settings',
        plugin: current.plugin.package.manifest.id,
        shortcut: 'mod+,',
      }),
    )
  }
  entries.push({ title: '返回', run: () => closeRunning() })
  return [{ title: current.record.title, entries }, ...viewActionPanelSections()]
}

export function openActions(sections: PanelSection[]) {
  dockOpen.set(false)
  panelSections.set(sections)
  actionsOpen.set(true)
}

export function toggleLauncherActions() {
  if (actionsOpen()) {
    actionsOpen.set(false)
    return
  }
  openActions(launcherPanelSections())
}


function globalLauncherEntries(): PanelEntry[] {
  return [
    { title: '插件市场', icon: 'store', run: () => openMarket() },
    { title: '插件管理', icon: 'puzzle', run: () => openPluginCenter() },
    { title: '设置', icon: 'settings', run: () => openGeneralSettings() },
    { title: '安装插件目录', icon: 'folder', run: () => void installFromFolder() },
    { title: '从 zip 安装插件', icon: 'download', run: () => void installFromZip() },
    { title: '重载插件', icon: 'refresh-cw', shortcut: 'mod+shift+r', run: () => void loadPlugins() },
    { title: '检查更新', icon: 'arrow-up', run: () => void checkForUpdates(true) },
  ]
}

export function marketPanelSections(): PanelSection[] {
  const sections: PanelSection[] = []
  const entry = selectedMarketEntry()
  const entries: PanelEntry[] = []
  if (entry) {
    entries.push({
      title: '查看详情',
      icon: 'eye',
      run: () => {
        marketSelected.set(entry.id)
      },
    })
    const plan = selectedMarketPlan()
    if (plan?.ok) {
      entries.push({
        title: MARKET_ACTION_LABELS[plan.action] ?? '安装',
        icon: 'download',
        run: () => void installMarketPlugin(entry),
      })
    }
    entries.push({
      title: '复制插件 ID',
      icon: 'copy',
      shortcut: 'mod+shift+c',
      run: () => {
        void Clipboard.writeText(entry.id)
          .then(() => showToast('已复制插件 ID'))
          .catch((error) => showToast(`复制失败：${String(error)}`, 'err'))
      },
    })
  }
  if (entries.length > 0) sections.push({ title: entry ? entry.title : '当前项', entries })
  sections.push({
    title: '插件市场',
    entries: [
      { title: '刷新市场索引', icon: 'refresh-cw', run: () => void loadMarketIndex() },
      ...globalLauncherEntries().filter((item) => item.title !== '重载插件' && item.title !== '检查更新'),
      { title: '重载插件', icon: 'refresh-cw', shortcut: 'mod+shift+r', run: () => void loadPlugins() },
      { title: '检查更新', icon: 'arrow-up', run: () => void checkForUpdates(true) },
    ],
  })
  return sections
}

export function pluginCenterPanelSections(): PanelSection[] {
  const sections: PanelSection[] = []
  const plugin = selectedPlugin()
  const entries: PanelEntry[] = []
  if (plugin) {
    const manifest = plugin.package.manifest
    if (settingsScopes(plugin).length > 0) {
      entries.push({ title: '打开设置', icon: 'settings', run: pluginCenterSettings })
    }
    entries.push({
      title: '复制插件 ID',
      icon: 'copy',
      shortcut: 'mod+shift+c',
      run: () => {
        void Clipboard.writeText(manifest.id)
          .then(() => showToast('已复制插件 ID'))
          .catch((error) => showToast(`复制失败：${String(error)}`, 'err'))
      },
    })
    if (plugin.dev !== undefined) {
      entries.push({
        title: '断开开发连接',
        icon: 'power-off',
        run: () => requestConfirm('断开开发连接', `断开「${manifest.title}」的本地开发连接？保存源码后会自动重连。`, pluginCenterDisconnect, '断开'),
      })
    } else {
      entries.push({ title: '回滚到上一版本', icon: 'rotate-ccw', run: pluginCenterRollback })
      entries.push({
        title: '卸载插件',
        icon: 'trash',
        danger: true,
        run: () => requestConfirm('卸载插件', `确定卸载「${manifest.title}」？它的命令、设置和偏好都会移除。`, pluginCenterUninstall, '卸载'),
      })
    }
  }
  if (entries.length > 0) sections.push({ title: plugin ? plugin.package.manifest.title : '当前项', entries })
  sections.push({
    title: '插件管理',
    entries: [
      { title: '重载插件', icon: 'refresh-cw', shortcut: 'mod+shift+r', run: pluginCenterReload },
      ...globalLauncherEntries().filter((item) => item.title !== '重载插件'),
    ],
  })
  return sections
}

export function settingsPanelSections(): PanelSection[] {
  const entries: PanelEntry[] = [...globalLauncherEntries()]
  if (settingsPage()) {
    entries.unshift({ title: '保存设置', icon: 'check', run: () => void saveSettings() })
  } else {
    entries.unshift({
      title: '恢复默认设置',
      icon: 'rotate-ccw',
      danger: true,
      run: () => {
        resetAppSettings()
        applyPluginList()
        void refreshLaunchAtLogin()
        showToast('已恢复默认设置')
      },
    })
  }
  return [{ title: '设置', entries }]
}

export function toggleViewActions() {
  if (actionsOpen()) {
    actionsOpen.set(false)
    return
  }
  if (running()) {
    openActions(commandPanelSections(running()!))
    return
  }
  const current = view()
  if (current === 'market') openActions(marketPanelSections())
  else if (current === 'plugins') openActions(pluginCenterPanelSections())
  else if (current === 'settings') openActions(settingsPanelSections())
  else openActions(launcherPanelSections())
}
