import { Clipboard, openUrl } from 'nsh'
import { openPath, revealPath } from 'nsh/desktop'
import { permissionsForManifest } from '../plugins/capabilities'
import type { Action } from '../plugins/types'
import { actionsOpen, argumentForm, confirmation, dockOpen, panelSections, plugins, running, showToast, view } from './state'
import {
  clipboardPathText,
  closeRunning,
  currentRow,
  findCommand,
  openArgumentForm,
  refreshRunning,
  runCommandAction,
} from './commands'
import { loadPlugins, widgetEntries } from './background'
import { openGeneralSettings, openSettings, settingsScopes } from './settings'
import { installFromFolder, installFromZip, rollbackPlugin, uninstall } from './install'
import { openMarket } from './market'
import { openPluginCenter } from './plugin-center'
import { disconnectDevPlugin } from './dev'
import { refreshFilesIndex } from './files'
import { checkForUpdates } from './updates'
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

export function launcherPanelSections(): PanelSection[] {
  const row = currentRow()
  const entries: PanelEntry[] = []
  if (row && (row.kind === 'command' || row.kind === 'trigger')) {
    const manifest = row.plugin.package.manifest
    entries.push(entryFromAction({ type: 'run', title: '运行', plugin: manifest.id, command: row.record.command.name }))
    if ((row.record.command.arguments ?? []).length > 0) {
      entries.push(
        entryFromAction({
          type: 'navigate',
          title: '填写参数…',
          page: 'arguments',
          plugin: manifest.id,
          command: row.record.command.name,
        }),
      )
    }
    if (settingsScopes(row.plugin).length > 0) {
      entries.push(
        entryFromAction({
          type: 'navigate',
          title: '插件设置…',
          page: 'settings',
          plugin: manifest.id,
          shortcut: 'mod+,',
        }),
      )
    }
    entries.push(
      entryFromAction({ type: 'copy', title: '复制命令 ID', value: row.record.id, shortcut: 'mod+shift+c' }),
    )
    entries.push(...widgetEntries(row.plugin))
    const permissions = permissionsForManifest(manifest)
    entries.push({ title: `权限：${permissions.capabilities.map((item) => item.label).join('、') || '无'}`, run: () => {} })
    if (row.plugin.dev) {
      entries.push({
        title: '断开开发连接',
        run: () =>
          requestConfirm(
            '断开开发连接',
            `断开「${manifest.title}」的本地开发连接？保存源码后会自动重连。`,
            () => disconnectDevPlugin(manifest.id),
            '断开',
          ),
      })
    } else {
      entries.push({ title: '回滚到上一版本', run: () => void rollbackPlugin(row.plugin) })
      entries.push({
        title: '卸载插件',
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
    if (first) entries.push(entryFromAction({ type: 'run', title: '运行', plugin: manifest.id, command: first.name }))
    if (settingsScopes(row.plugin).length > 0) {
      entries.push(
        entryFromAction({
          type: 'navigate',
          title: '插件设置…',
          page: 'settings',
          plugin: manifest.id,
          shortcut: 'mod+,',
        }),
      )
    }
    entries.push(entryFromAction({ type: 'copy', title: '复制插件 ID', value: manifest.id, shortcut: 'mod+shift+c' }))
    entries.push(...widgetEntries(row.plugin))
    const permissions = permissionsForManifest(manifest)
    entries.push({ title: `权限：${permissions.capabilities.map((item) => item.label).join('、') || '无'}`, run: () => {} })
    if (row.plugin.dev) {
      entries.push({
        title: '断开开发连接',
        run: () =>
          requestConfirm(
            '断开开发连接',
            `断开「${manifest.title}」的本地开发连接？保存源码后会自动重连。`,
            () => disconnectDevPlugin(manifest.id),
            '断开',
          ),
      })
    } else {
      entries.push({ title: '回滚到上一版本', run: () => void rollbackPlugin(row.plugin) })
      entries.push({
        title: '卸载插件',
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
    if (paths) {
      entries.push(entryFromAction({ type: 'copy', title: '复制路径', value: paths, shortcut: 'mod+shift+c' }))
    }
    const first = row.files.find((file) => typeof file.path === 'string')
    if (first?.path) {
      entries.push(
        entryFromAction({ type: 'reveal', title: '在 Finder 中显示', path: first.path, shortcut: 'mod+shift+f' }),
      )
    }
  } else if (row?.kind === 'file') {
    entries.push(entryFromAction({ type: 'open-path', title: '打开', path: row.path }))
    entries.push(
      entryFromAction({ type: 'reveal', title: '在 Finder 中显示', path: row.path, shortcut: 'mod+shift+f' }),
    )
    entries.push(entryFromAction({ type: 'copy', title: '复制路径', value: row.path, shortcut: 'mod+shift+c' }))
  } else if (row?.kind === 'app') {
    entries.push(entryFromAction({ type: 'open-path', title: '打开', path: row.path }))
    entries.push(
      entryFromAction({ type: 'reveal', title: '在 Finder 中显示', path: row.path, shortcut: 'mod+shift+f' }),
    )
    entries.push(entryFromAction({ type: 'copy', title: '复制路径', value: row.path, shortcut: 'mod+shift+c' }))
  }
  const sections: PanelSection[] = []
  if (entries.length > 0) sections.push({ title: '当前项', entries })
  sections.push({
    title: '启动器',
    entries: [
      { title: '插件市场…', run: () => openMarket() },
      { title: '插件管理…', run: () => openPluginCenter() },
      { title: '设置…', run: () => openGeneralSettings() },
      { title: '安装插件目录…', run: () => void installFromFolder() },
      { title: '从 zip 安装插件…', run: () => void installFromZip() },
      entryFromAction({ type: 'refresh', title: '重载插件', shortcut: 'mod+shift+r' }),
      { title: '重建文件索引', run: () => refreshFilesIndex() },
      { title: '检查更新', run: () => void checkForUpdates(true) },
    ],
  })
  return sections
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
  return [{ title: current.record.title, entries }]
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
