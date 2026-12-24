import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ensureNsh, ensureSdk } from './sdk.mjs'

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

export function runInit(positional, flags) {
  const name = (positional[0] ?? 'my-plugin').trim()
  if (!/^[a-z0-9][a-z0-9.-]*$/.test(name)) throw new Error('插件项目名只能包含小写字母、数字、短横线和点')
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
  ensureSdk(target)
  console.log(`\n已创建插件项目：${target}`)
  console.log('接下来：')
  console.log(`  cd ${name}`)
  console.log('  knock dev     # 本地热更新开发')
  console.log('  knock build   # 打包到 dist/<id>.zip')
}
