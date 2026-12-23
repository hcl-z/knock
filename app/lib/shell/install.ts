import { Picker } from 'nsh'
import { exists, mkdir, readdir, readFile, rename, unlink as fsUnlink, rmdir, writeFile } from 'fs/promises'
import { readZip, type InstallFile } from '../plugins/install'
import { installVersion, rollbackVersion, type VersionFs } from '../plugins/versions'
import type { LoadedPlugin } from '../plugins/loader'
import { pluginsRoot, showToast } from './state'
import { forgetPluginPreferences, removeTree, setPluginEnabled } from './data'
import { keychainDeleteService } from './native-extras'
import { loadPlugins } from './background'

export const installFs: VersionFs = {
  exists: (path) => exists(path),
  mkdir: async (path) => {
    await mkdir(path, { recursive: true })
  },
  writeFile: (path, data) => writeFile(path, data),
  readFile: (path) => readFile(path),
  rename: (from, to) => rename(from, to),
  unlink: (path) => fsUnlink(path),
  rmdir: (path) => rmdir(path),
  readdir: (path) => readdir(path),
}

export async function installPluginFiles(files: InstallFile[]) {
  if (!pluginsRoot) return
  const result = await installVersion(files, { root: pluginsRoot, fs: installFs })
  if (!result.ok) {
    showToast(result.error, 'err')
    return
  }
  showToast(`已安装 ${result.record.id} ${result.record.version}+${result.record.build}`)
  await loadPlugins()
}

export async function installFromFolder() {
  if (!pluginsRoot) return
  const picked = await Picker.pickFolder().catch(() => [])
  const files: InstallFile[] = []
  for (const file of picked) {
    if (!file.file) continue
    files.push({ path: file.relativePath, bytes: await file.file.bytes() })
  }
  if (files.length === 0) {
    showToast('所选文件夹为空', 'err')
    return
  }
  await installPluginFiles(files)
}

export async function installFromZip() {
  if (!pluginsRoot) return
  const picked = await Picker.pickFiles({ multiple: false, filters: [{ name: '插件包', extensions: ['zip'] }] }).catch(() => [])
  const file = picked[0]?.file
  if (!file) return
  let files: InstallFile[]
  try {
    files = readZip(await file.bytes())
  } catch (error) {
    showToast(`读取 zip 失败：${String(error)}`, 'err')
    return
  }
  await installPluginFiles(files)
}

export async function rollbackPlugin(plugin: LoadedPlugin) {
  if (!pluginsRoot) return
  const result = await rollbackVersion(plugin.package.manifest.id, { root: pluginsRoot, fs: installFs })
  if (!result.ok) {
    showToast(result.error, 'err')
    return
  }
  showToast(`已回滚到 ${result.record.version}+${result.record.build}`)
  await loadPlugins()
}

export async function uninstall(row: { plugin: LoadedPlugin }) {
  const { plugin } = row
  if (!plugin.dir) return
  const id = plugin.package.manifest.id
  await removeTree(plugin.dir)
  try {
    await keychainDeleteService(`knock:${id}`)
  } catch {}
  await forgetPluginPreferences(id).catch(() => {})
  setPluginEnabled(id, true)
  showToast(`已卸载 ${plugin.package.manifest.title}`)
  await loadPlugins()
}
