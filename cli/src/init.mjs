import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const TEXT_EXTENSIONS = new Set(['.json', '.ts', '.tsx', '.md', '.svg', '.txt'])

function templateRoot(template) {
  const here = dirname(fileURLToPath(import.meta.url))
  return resolve(here, '..', 'templates', template)
}

function replaceInTree(dir, values) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    const info = statSync(full)
    if (info.isDirectory()) {
      replaceInTree(full, values)
      continue
    }
    const dot = name.lastIndexOf('.')
    const ext = name === '.gitignore' ? '.txt' : dot >= 0 ? name.slice(dot) : ''
    if (!TEXT_EXTENSIONS.has(ext) && name !== '.gitignore') continue
    let text = readFileSync(full, 'utf8')
    for (const [key, value] of Object.entries(values)) text = text.replaceAll(`{{${key}}}`, value)
    writeFileSync(full, text)
  }
}

function ensureNsh() {
  const result = spawnSync('nsh', ['--version'], { encoding: 'utf8' })
  if (result.error || result.status !== 0) {
    throw new Error('找不到 nsh，请先安装 NSH CLI（nsh 需要在 PATH 中）')
  }
}

export function runInit(positional, flags) {
  const name = (positional[0] ?? 'my-plugin').trim()
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new Error('插件项目名只能包含小写字母、数字和短横线')
  const template = flags.template ?? 'basic'
  const source = templateRoot(template)
  if (!existsSync(source)) throw new Error(`找不到模板：${template}`)
  const id = flags.id ?? `com.example.${name.replace(/[^a-z0-9]+/g, '-')}`
  const title = flags.title ?? name
  const target = resolve(process.cwd(), name)
  if (existsSync(target) && readdirSync(target).length > 0) {
    throw new Error(`目录已存在且不为空：${target}`)
  }
  mkdirSync(target, { recursive: true })
  cpSync(source, target, { recursive: true })
  replaceInTree(target, { name, id, title })
  ensureNsh()
  const sdkPath = process.env.KNOCK_SDK_PATH
  const addArgs = sdkPath ? ['add', '--path', resolve(sdkPath)] : ['add', 'github:hcl-z/knock']
  const added = spawnSync('nsh', addArgs, { cwd: target, stdio: 'inherit' })
  if (added.error) throw new Error(`无法运行 nsh add：${added.error.message}`)
  if (added.status !== 0) throw new Error('nsh add knock-sdk 失败')
  console.log(`\n已创建插件项目：${target}`)
  console.log('接下来：')
  console.log(`  cd ${name}`)
  console.log('  knock dev     # 本地热更新开发')
  console.log('  knock build   # 打包到 dist/<id>.zip')
}
