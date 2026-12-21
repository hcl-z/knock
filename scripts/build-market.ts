// @ts-nocheck
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { capabilitySummary } from '../lib/plugins/capabilities'
import { hashFiles } from '../lib/plugins/install'
import { validatePluginManifest } from '../lib/plugins/validate'

const root = join(import.meta.dir, '..')
const srcRoot = join(root, 'plugins-src')
const outRoot = join(root, 'market')
const tmpRoot = join(outRoot, '.tmp')
const baseUrl = (process.env.MARKET_BASE_URL ?? 'http://127.0.0.1:8123').replace(/\/+$/, '')
const syncIndex = !process.argv.includes('--no-sync')

function crc32(bytes) {
  let crc = 0xffffffff
  for (let index = 0; index < bytes.length; index += 1) {
    crc ^= bytes[index]
    for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1
  }
  return (crc ^ 0xffffffff) >>> 0
}

function createZip(files) {
  const encoder = new TextEncoder()
  const chunks = []
  const entries = []
  let offset = 0
  for (const file of files) {
    const name = encoder.encode(file.path)
    const crc = crc32(file.bytes)
    const size = file.bytes.length
    const header = new Uint8Array(30 + name.length)
    const view = new DataView(header.buffer)
    view.setUint32(0, 0x04034b50, true)
    view.setUint16(4, 20, true)
    view.setUint16(6, 0x0800, true)
    view.setUint16(8, 0, true)
    view.setUint32(14, crc, true)
    view.setUint32(18, size, true)
    view.setUint32(22, size, true)
    view.setUint16(26, name.length, true)
    header.set(name, 30)
    chunks.push(header, file.bytes)
    entries.push({ name, crc, size, offset })
    offset += header.length + size
  }
  const dirStart = offset
  for (const entry of entries) {
    const header = new Uint8Array(46 + entry.name.length)
    const view = new DataView(header.buffer)
    view.setUint32(0, 0x02014b50, true)
    view.setUint16(4, 20, true)
    view.setUint16(6, 20, true)
    view.setUint16(8, 0x0800, true)
    view.setUint32(16, entry.crc, true)
    view.setUint32(20, entry.size, true)
    view.setUint32(24, entry.size, true)
    view.setUint16(28, entry.name.length, true)
    view.setUint32(42, entry.offset, true)
    header.set(entry.name, 46)
    chunks.push(header)
    offset += header.length
  }
  const eocd = new Uint8Array(22)
  const ev = new DataView(eocd.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(8, entries.length, true)
  ev.setUint16(10, entries.length, true)
  ev.setUint32(12, offset - dirStart, true)
  ev.setUint32(16, dirStart, true)
  chunks.push(eocd)
  const out = new Uint8Array(offset + eocd.length)
  let position = 0
  for (const chunk of chunks) {
    out.set(chunk, position)
    position += chunk.length
  }
  return out
}

function buildEntry(pluginDir, entry, name) {
  const out = join(tmpRoot, name)
  mkdirSync(out, { recursive: true })
  const result = Bun.spawnSync(['nsh', 'build', join(pluginDir, entry), '-o', out], { stdout: 'pipe', stderr: 'pipe' })
  if (result.exitCode !== 0) {
    console.error(new TextDecoder().decode(result.stderr))
    process.exit(1)
  }
  return new Uint8Array(readFileSync(join(out, 'bundle.js')))
}

function dataDirOfApp() {
  const appId = JSON.parse(readFileSync(join(root, 'nsh.json'), 'utf8')).id
  if (!appId) return null
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Application Support', appId)
  if (process.platform === 'win32') return join(process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), appId)
  return join(process.env.XDG_DATA_HOME ?? join(homedir(), '.local', 'share'), appId)
}

rmSync(outRoot, { recursive: true, force: true })
mkdirSync(outRoot, { recursive: true })

const encoder = new TextEncoder()
const plugins = []

for (const dir of readdirSync(srcRoot).sort()) {
  const pluginDir = join(srcRoot, dir)
  const manifestPath = join(pluginDir, 'plugin.json')
  if (!existsSync(manifestPath)) continue
  const manifestText = readFileSync(manifestPath, 'utf8')
  const validation = validatePluginManifest(JSON.parse(manifestText))
  if (!validation.manifest) {
    const first = validation.issues.find((item) => item.level === 'error')
    console.error(`${dir}: 校验失败 ${first?.path ?? ''} ${first?.message ?? ''}`)
    process.exit(1)
  }
  const manifest = validation.manifest
  const files = [{ path: 'plugin.json', bytes: encoder.encode(manifestText) }]
  for (const command of manifest.commands) {
    files.push({ path: `bundles/${command.name}.js`, bytes: buildEntry(pluginDir, command.entry, `${manifest.id}/${command.name}`) })
  }
  for (const widget of manifest.widgets ?? []) {
    files.push({
      path: `bundles/widget-${widget.name}.js`,
      bytes: buildEntry(pluginDir, widget.entry, `${manifest.id}/widget-${widget.name}`),
    })
  }
  if (manifest.resources) {
    files.push({ path: 'bundles/resources.js', bytes: buildEntry(pluginDir, manifest.resources.entry, `${manifest.id}/resources`) })
  }
  const zip = createZip(files)
  writeFileSync(join(outRoot, `${manifest.id}.zip`), zip)
  plugins.push({
    id: manifest.id,
    name: manifest.name,
    title: manifest.title,
    description: manifest.description,
    author: manifest.author,
    version: manifest.version,
    build: manifest.build,
    icon: manifest.icon,
    categories: manifest.categories,
    keywords: manifest.keywords ?? [],
    permissions: capabilitySummary(manifest.capabilities).capabilities.map((item) => item.label),
    downloadUrl: `${baseUrl}/${manifest.id}.zip`,
    hash: hashFiles(files),
    size: zip.length,
    minRuntime: manifest.runtime?.nsh,
  })
  console.log(`已打包 ${manifest.id} ${manifest.version}+${manifest.build} (${zip.length} B)`)
}

rmSync(tmpRoot, { recursive: true, force: true })

const index = { version: 1, updatedAt: new Date().toISOString(), plugins }
const indexText = `${JSON.stringify(index, null, 2)}\n`
writeFileSync(join(outRoot, 'market.json'), indexText)
console.log(`市场索引：${join(outRoot, 'market.json')}（${plugins.length} 个插件）`)

if (syncIndex) {
  const dataDir = dataDirOfApp()
  if (dataDir) {
    mkdirSync(dataDir, { recursive: true })
    writeFileSync(join(dataDir, 'market.json'), indexText)
    console.log(`已写入应用数据目录：${join(dataDir, 'market.json')}`)
  }
}
console.log(`下载地址前缀：${baseUrl}，用 \`bun scripts/market-server.ts\` 提供下载`)
