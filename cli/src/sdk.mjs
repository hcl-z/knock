import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

function projectName(root) {
  const slug = basename(root)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return /^[a-z]/.test(slug) ? slug : `plugin-${slug || 'app'}`
}

function runNsh(args, cwd) {
  const result = spawnSync('nsh', args, { cwd, encoding: 'utf8' })
  if (result.error) throw new Error('找不到 nsh，请先安装 NSH CLI 并确保 nsh 在 PATH 中')
  return result
}

export function ensureNsh() {
  const result = runNsh(['--version'], process.cwd())
  if (result.status !== 0) {
    throw new Error(`nsh --version 失败：${(result.stderr || result.stdout || '').trim()}`)
  }
}

export function ensureSdk(root) {
  const configPath = join(root, 'nsh.json')
  let config = { name: projectName(root), version: '0.1.0' }
  if (existsSync(configPath)) {
    try {
      config = JSON.parse(readFileSync(configPath, 'utf8'))
    } catch (error) {
      throw new Error(`nsh.json 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`)
    }
  } else {
    writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`)
  }
  const dependency = config.dependencies?.['knock-sdk']
  const lockPath = join(root, 'nsh.lock')
  if (dependency !== undefined) {
    if (dependency && typeof dependency === 'object' && typeof dependency.path === 'string' && !existsSync(resolve(root, dependency.path))) {
      throw new Error(`knock-sdk 本地路径不存在：${resolve(root, dependency.path)}`)
    }
    if (existsSync(lockPath)) return
    const updated = runNsh(['update'], root)
    if (updated.status !== 0) {
      const detail = [updated.stderr, updated.stdout].filter(Boolean).join('\n').trim()
      throw new Error(`无法生成 nsh.lock：${detail || 'nsh update 失败'}`)
    }
    console.log('已生成 nsh.lock')
    return
  }
  const sdkPath = process.env.KNOCK_SDK_PATH
  const args = sdkPath ? ['add', '--path', resolve(sdkPath)] : ['add', 'github:hcl-z/knock']
  const added = runNsh(args, root)
  if (added.status !== 0) {
    const detail = [added.stderr, added.stdout].filter(Boolean).join('\n').trim()
    throw new Error(`无法引入 knock-sdk：${detail || 'nsh add 失败'}（可设置 KNOCK_SDK_PATH 指向本地 SDK 仓库）`)
  }
  console.log(sdkPath ? `已引入 knock-sdk（本地 ${resolve(sdkPath)}）` : '已引入 knock-sdk（github:hcl-z/knock）')
}
