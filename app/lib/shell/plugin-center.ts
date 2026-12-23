import { pluginCenterQuery, pluginCenterSelected, resetLauncher, showToast, view, visible, showLauncher, actionsOpen, dockOpen, running, plugins } from './state'
import { closeRunning } from './commands'
import { openSettings } from './settings'
import { rollbackPlugin, uninstall } from './install'
import { loadPlugins } from './background'
import { disconnectDevPlugin } from './dev'

export const PLUGIN_MODE_LABELS: Record<string, string> = {
  view: '界面',
  'no-view': '后台',
  'menu-bar': '菜单栏',
  service: '常驻服务',
  widget: '小组件',
}

export function openPluginCenter() {
  actionsOpen.set(false)
  dockOpen.set(false)
  pluginCenterQuery.set('')
  pluginCenterSelected.set(null)
  if (!visible()) {
    resetLauncher()
    showLauncher()
  }
  view.set('plugins')
}

export function closePluginCenter() {
  pluginCenterSelected.set(null)
  view.set('launcher')
}

export function backToPluginList() {
  pluginCenterSelected.set(null)
}

export function pluginCenterList() {
  const text = pluginCenterQuery().trim().toLowerCase()
  const list = plugins()
  if (!text) return list
  return list.filter((plugin) => {
    const manifest = plugin.package.manifest
    return (
      manifest.title.toLowerCase().includes(text) ||
      manifest.id.toLowerCase().includes(text) ||
      manifest.description.toLowerCase().includes(text) ||
      manifest.name.toLowerCase().includes(text)
    )
  })
}

export function selectedPlugin() {
  const id = pluginCenterSelected()
  if (!id) return null
  return plugins().find((plugin) => plugin.package.manifest.id === id) ?? null
}

export function pluginCenterSettings() {
  const plugin = selectedPlugin()
  if (!plugin) return
  if (running()) closeRunning()
  openSettings(plugin)
}

export function pluginCenterRollback() {
  const plugin = selectedPlugin()
  if (!plugin || plugin.dev) return
  void rollbackPlugin(plugin)
}

export function pluginCenterUninstall() {
  const plugin = selectedPlugin()
  if (!plugin || plugin.dev) return
  pluginCenterSelected.set(null)
  void uninstall({ plugin })
}

export function pluginCenterDisconnect() {
  const plugin = selectedPlugin()
  if (!plugin?.dev) return
  const id = plugin.package.manifest.id
  pluginCenterSelected.set(null)
  disconnectDevPlugin(id)
}

export function pluginCenterReload() {
  void loadPlugins()
  showToast('已重载插件')
}
