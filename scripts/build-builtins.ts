// @ts-nocheck
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dir, '..')
const srcRoot = join(root, 'plugins-src')
const outRoot = join(root, '.builtins')
const packages = []

for (const dir of readdirSync(srcRoot).sort()) {
  const pluginDir = join(srcRoot, dir)
  const manifest = JSON.parse(readFileSync(join(pluginDir, 'plugin.json'), 'utf8'))
  const target = join(outRoot, manifest.id)
  rmSync(target, { recursive: true, force: true })
  const bundles = {}
  for (const command of manifest.commands) {
    const out = join(target, command.name)
    mkdirSync(out, { recursive: true })
    const res = Bun.spawnSync(['nsh', 'build', join(pluginDir, command.entry), '-o', out], { stdout: 'pipe', stderr: 'pipe' })
    if (res.exitCode !== 0) {
      console.error(new TextDecoder().decode(res.stderr))
      process.exit(1)
    }
    bundles[command.name] = readFileSync(join(out, 'bundle.js'), 'utf8')
  }
  for (const widget of manifest.widgets ?? []) {
    const out = join(target, `widget-${widget.name}`)
    mkdirSync(out, { recursive: true })
    const res = Bun.spawnSync(['nsh', 'build', join(pluginDir, widget.entry), '-o', out], { stdout: 'pipe', stderr: 'pipe' })
    if (res.exitCode !== 0) {
      console.error(new TextDecoder().decode(res.stderr))
      process.exit(1)
    }
    bundles[`widget:${widget.name}`] = readFileSync(join(out, 'bundle.js'), 'utf8')
  }
  if (manifest.resources) {
    const out = join(target, 'resources')
    mkdirSync(out, { recursive: true })
    const res = Bun.spawnSync(['nsh', 'build', join(pluginDir, manifest.resources.entry), '-o', out], { stdout: 'pipe', stderr: 'pipe' })
    if (res.exitCode !== 0) {
      console.error(new TextDecoder().decode(res.stderr))
      process.exit(1)
    }
    bundles.resources = readFileSync(join(out, 'bundle.js'), 'utf8')
  }
  packages.push({ manifest, bundles })
}

const lines = [
  "import type { PluginManifest } from './lib/plugins/types'",
  '',
  'export type BuiltinPackage = { manifest: PluginManifest; bundles: Record<string, string> }',
  '',
  `export const BUILTIN_PACKAGES: BuiltinPackage[] = ${JSON.stringify(packages)}`,
  '',
]
writeFileSync(join(root, 'plugins-builtin.ts'), lines.join('\n'))
console.log(`wrote ${packages.length} builtin packages`)
