// @ts-nocheck
import { existsSync, statSync } from 'node:fs'
import { join, normalize, sep } from 'node:path'

const root = join(import.meta.dir, '..', 'market')
const port = Number(process.env.MARKET_PORT ?? 8123)

if (!existsSync(root)) {
  console.error('没有 market 目录，先运行 `bun scripts/build-market.ts`')
  process.exit(1)
}

const server = Bun.serve({
  hostname: '127.0.0.1',
  port,
  fetch(request) {
    const url = new URL(request.url)
    const name = decodeURIComponent(url.pathname).replace(/^\/+/, '')
    if (!name || name.includes('..') || name.includes('\\')) return new Response('not found', { status: 404 })
    const file = normalize(join(root, name))
    if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) {
      return new Response('not found', { status: 404 })
    }
    return new Response(Bun.file(file))
  },
})

console.log(`市场服务已启动：http://127.0.0.1:${server.port}`)
console.log(`提供目录：${root}`)
