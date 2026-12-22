import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { buildToDisk } from './build.mjs'

const SKIP_NAMES = new Set(['.nsh', '.git', 'node_modules', 'dist', '.DS_Store'])

function run(command, args, cwd, options = {}) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', ...options })
  if (result.error) throw new Error(`无法运行 ${command}：${result.error.message}`)
  return result
}

function isRepoDir(dir) {
  return existsSync(join(dir, 'marketplace.json')) && existsSync(join(dir, 'plugins'))
}

function findRepo(cwd, explicit) {
  if (explicit) {
    const dir = resolve(cwd, explicit)
    if (!isRepoDir(dir)) throw new Error(`不是 knock-plugins 仓库：${dir}`)
    return dir
  }
  if (process.env.KNOCK_PLUGINS_DIR) {
    const dir = resolve(cwd, process.env.KNOCK_PLUGINS_DIR)
    if (isRepoDir(dir)) return dir
  }
  let current = resolve(cwd)
  while (true) {
    if (isRepoDir(current)) return current
    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }
  const sibling = resolve(cwd, '..', 'knock-plugins')
  if (isRepoDir(sibling)) return sibling
  throw new Error('找不到 knock-plugins 仓库：请先 clone hcl-z/knock-plugins，或用 --repo <目录> / 环境变量 KNOCK_PLUGINS_DIR 指定')
}

function copyPluginSource(fromDir, toDir) {
  if (resolve(fromDir) === resolve(toDir)) return
  rmSync(toDir, { recursive: true, force: true })
  mkdirSync(toDir, { recursive: true })
  const filter = (source) => {
    const name = source.split(/[\\/]/).pop() ?? ''
    return !SKIP_NAMES.has(name)
  }
  for (const name of ['plugin.json', 'README.md']) {
    const source = join(fromDir, name)
    if (existsSync(source) && statSync(source).isFile()) cpSync(source, join(toDir, name))
  }
  const src = join(fromDir, 'src')
  if (existsSync(src)) cpSync(src, join(toDir, 'src'), { recursive: true, filter })
}

export function runPublish(cwd, flags = {}) {
  const repo = findRepo(cwd, typeof flags.repo === 'string' ? flags.repo : undefined)
  const dryRun = flags['dry-run'] === true
  const commit = flags.commit === true || flags.push === true
  const push = flags.push === true
  const build = buildToDisk(cwd, { outDir: 'dist' })
  const id = build.manifest.id
  if (typeof id !== 'string' || !id) throw new Error('plugin.json 缺少 id')
  const version = `${build.manifest.version}+${build.manifest.build}`
  if (dryRun) {
    console.log(`将发布 ${id} ${version} 到 ${repo}`)
    console.log(`  plugins/${id}/`)
    console.log(`  packages/${id}.zip · ${build.size} B · sha256 ${build.hash}`)
    return { id, repo, zip: build.zipPath, size: build.size, hash: build.hash, dryRun: true }
  }
  mkdirSync(join(repo, 'plugins'), { recursive: true })
  mkdirSync(join(repo, 'packages'), { recursive: true })
  copyPluginSource(cwd, join(repo, 'plugins', id))
  cpSync(build.zipPath, join(repo, 'packages', `${id}.zip`))
  const generator = join(repo, 'scripts', 'generate-marketplace.mjs')
  if (existsSync(generator)) {
    const generated = run(process.execPath, [generator], repo, { stdio: 'inherit' })
    if (generated.status !== 0) throw new Error('生成 marketplace.json 失败')
  }
  console.log(`已写入 ${repo}`)
  console.log(`  plugins/${id}/`)
  console.log(`  packages/${id}.zip · ${build.size} B · sha256 ${build.hash}`)
  if (!commit) {
    console.log('下一步：在仓库中提交并推送，或用 --commit / --push 让 knock publish 代劳。')
    return { id, repo, zip: join(repo, 'packages', `${id}.zip`), size: build.size, hash: build.hash }
  }
  const inside = run('git', ['rev-parse', '--is-inside-work-tree'], repo)
  if (inside.status !== 0) throw new Error(`不是 git 仓库：${repo}`)
  const paths = ['plugins/' + id, 'packages/' + id + '.zip']
  if (existsSync(join(repo, 'marketplace.json'))) paths.push('marketplace.json')
  const added = run('git', ['add', ...paths], repo)
  if (added.status !== 0) throw new Error(added.stderr || 'git add 失败')
  const staged = run('git', ['diff', '--cached', '--quiet', '--', ...paths], repo)
  if (staged.status === 0) {
    console.log('没有需要提交的变化。')
    return { id, repo, zip: join(repo, 'packages', `${id}.zip`), size: build.size, hash: build.hash }
  }
  const committed = run('git', ['commit', '-m', `chore(plugin): publish ${id} ${version}`], repo)
  if (committed.status !== 0) throw new Error(committed.stderr || committed.stdout || 'git commit 失败')
  console.log(`已提交：chore(plugin): publish ${id} ${version}`)
  if (push) {
    const pushed = run('git', ['push'], repo, { stdio: 'inherit' })
    if (pushed.status !== 0) throw new Error('git push 失败')
    console.log('已推送到远端。')
  }
  return { id, repo, zip: join(repo, 'packages', `${id}.zip`), size: build.size, hash: build.hash }
}
