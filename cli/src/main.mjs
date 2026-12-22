import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildToDisk } from './build.mjs'
import { runDev } from './dev.mjs'
import { runInit } from './init.mjs'
import { runPublish } from './publish.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const pkg = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'))

function parseFlags(args, booleans = []) {
  const positional = []
  const flags = {}
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--') continue
    if (arg.startsWith('--')) {
      const [key, inline] = arg.slice(2).split('=', 2)
      if (booleans.includes(key)) {
        flags[key] = inline === undefined ? true : inline !== 'false'
      } else if (inline !== undefined) {
        flags[key] = inline
      } else {
        const next = args[index + 1]
        if (next !== undefined && !next.startsWith('--')) {
          flags[key] = next
          index += 1
        } else {
          flags[key] = true
        }
      }
    } else {
      positional.push(arg)
    }
  }
  return { positional, flags }
}

function help() {
  console.log(`knock ${pkg.version} — Knock 插件工具

用法：
  knock init [name] [--id <id>] [--title <标题>] [--template basic]
  knock build [--out <目录>] [--json]
  knock dev
  knock publish [--repo <目录>] [--dry-run] [--commit] [--push]
  knock --version`)
}

export async function main(argv) {
  const [command, ...rest] = argv
  if (!command || command === '--help' || command === '-h' || command === 'help') {
    help()
    return
  }
  if (command === '--version' || command === '-v') {
    console.log(pkg.version)
    return
  }
  if (command === 'init') {
    const { positional, flags } = parseFlags(rest)
    runInit(positional, flags)
    return
  }
  if (command === 'build') {
    const { flags } = parseFlags(rest, ['json'])
    const result = buildToDisk(process.cwd(), { outDir: typeof flags.out === 'string' ? flags.out : 'dist' })
    if (flags.json) {
      console.log(JSON.stringify({ zip: result.zipPath, size: result.size, hash: result.hash, id: result.manifest.id }))
    } else {
      console.log(`已打包 ${result.manifest.id} ${result.manifest.version}+${result.manifest.build}`)
      console.log(`  ${result.zipPath}`)
      console.log(`  ${result.size} B · sha256 ${result.hash}`)
    }
    return
  }
  if (command === 'dev') {
    parseFlags(rest)
    await runDev(process.cwd())
    return
  }
  if (command === 'publish') {
    const { flags } = parseFlags(rest, ['dry-run', 'commit', 'push'])
    runPublish(process.cwd(), flags)
    return
  }
  throw new Error(`未知命令：${command}\n\n${help.toString()}`)
}
