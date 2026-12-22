import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, unlinkSync, watch, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { buildPlugin, readManifest } from './build.mjs'

const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.css': 'text/css',
  '.txt': 'text/plain',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
}

function sessionDir() {
  return join(homedir(), '.knock', 'dev')
}

function isAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

function cleanupStaleSessions(dir) {
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.json')) continue
    const file = join(dir, name)
    try {
      const data = JSON.parse(readFileSync(file, 'utf8'))
      if (!isAlive(data.pid)) unlinkSync(file)
    } catch {
      try {
        unlinkSync(file)
      } catch {}
    }
  }
}

function sendJson(response, status, value) {
  const body = JSON.stringify(value)
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  response.end(body)
}

function shouldIgnore(filename) {
  if (!filename) return false
  const normalized = filename.split('\\').join('/')
  return (
    normalized.startsWith('dist/') ||
    normalized.startsWith('.git/') ||
    normalized.startsWith('.nsh/') ||
    normalized.startsWith('node_modules/') ||
    normalized.includes('/node_modules/') ||
    normalized.includes('/.git/') ||
    normalized.includes('/.nsh/')
  )
}

function readBody(request, limit = 256 * 1024) {
  return new Promise((resolvePromise, reject) => {
    const chunks = []
    let size = 0
    request.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('请求体过大'))
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => resolvePromise(Buffer.concat(chunks).toString('utf8')))
    request.on('error', reject)
  })
}

function safeStartsWith(target, root) {
  const a = normalize(target)
  const b = normalize(root)
  return a === b || a.startsWith(b.endsWith(sep) ? b : b + sep)
}

function formatLog(entry) {
  const level = typeof entry.level === 'string' ? entry.level : 'log'
  const command = typeof entry.command === 'string' && entry.command ? `[${entry.command}] ` : ''
  const args = Array.isArray(entry.args) ? entry.args.map((item) => (typeof item === 'string' ? item : JSON.stringify(item))).join(' ') : String(entry.message ?? '')
  return `[插件 ${level}] ${command}${args}`
}

export async function runDev(pluginDir) {
  const root = resolve(pluginDir)
  let initial
  try {
    initial = readManifest(root)
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : String(error))
  }
  const pluginId = initial.manifest.id
  if (typeof pluginId !== 'string' || !pluginId) throw new Error('plugin.json 缺少 id')
  const dir = sessionDir()
  mkdirSync(dir, { recursive: true })
  cleanupStaleSessions(dir)

  const token = randomBytes(16).toString('hex')
  const sessionFile = join(dir, `${pluginId}.json`)
  let current = null
  let manifestText = initial.manifestText
  let manifestHash = createHash('sha256').update(initial.manifestText).digest('hex')
  let state = { revision: 0, pluginId, manifestHash, error: null }
  let server = null
  let timer = null
  let building = false
  let pending = false
  let closing = false
  let connected = false
  let lastSeen = 0

  function rebuild() {
    if (closing) return
    if (building) {
      pending = true
      return
    }
    building = true
    const started = Date.now()
    try {
      const result = buildPlugin(root, { quiet: true, keepAssets: true })
      const previous = current
      current = result
      if (previous) previous.cleanup()
      manifestText = result.manifestText
      manifestHash = createHash('sha256').update(manifestText).digest('hex')
      state = { revision: state.revision + 1, pluginId, manifestHash, error: null }
      console.log(`构建成功 ${pluginId} rev ${state.revision}（${Date.now() - started}ms，${result.files.length} 个文件）`)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      state = { ...state, error: message }
      console.error(`构建失败：${message}`)
    } finally {
      building = false
      if (pending) {
        pending = false
        rebuild()
      }
    }
  }

  function serveAsset(request, response, entryKey, rest) {
    const assetsDir = current?.assetDirs?.[entryKey]
    if (!assetsDir) {
      response.writeHead(404)
      response.end('asset not found')
      return
    }
    let decoded
    try {
      decoded = decodeURIComponent(rest)
    } catch {
      response.writeHead(400)
      response.end('bad path')
      return
    }
    const file = normalize(join(assetsDir, decoded))
    if (!safeStartsWith(file, assetsDir) || !existsSync(file) || statSync(file).isDirectory()) {
      response.writeHead(404)
      response.end('asset not found')
      return
    }
    const body = readFileSync(file)
    response.writeHead(200, {
      'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'content-length': body.length,
      'cache-control': 'no-store',
    })
    response.end(body)
  }

  async function handler(request, response) {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1')
    const headerToken = request.headers['x-knock-token']
    const queryToken = url.searchParams.get('token')
    const pathToken = /^\/t\/([^/]+)(\/.*)$/.exec(url.pathname)
    const authorized =
      headerToken === token ||
      queryToken === token ||
      (pathToken !== null && decodeURIComponent(pathToken[1]) === token)
    if (!authorized) {
      sendJson(response, 401, { error: 'unauthorized' })
      return
    }
    let pathname = url.pathname
    if (pathToken) pathname = pathToken[2]
    const revisioned = /^\/r\/\d+(\/.*)$/.exec(pathname)
    if (revisioned) pathname = revisioned[1]
    lastSeen = Date.now()
    if (!connected) {
      connected = true
      console.log(`Knock 已连接（${pluginId} rev ${state.revision}）`)
    }

    if (request.method === 'GET' && pathname === '/state') {
      sendJson(response, 200, state)
      return
    }
    if (request.method === 'GET' && pathname === '/manifest') {
      response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      response.end(manifestText)
      return
    }
    if (request.method === 'GET' && pathname === '/bundles') {
      sendJson(response, 200, current?.bundles ?? {})
      return
    }
    if (request.method === 'POST' && pathname === '/log') {
      try {
        const body = await readBody(request)
        const parsed = body ? JSON.parse(body) : null
        const entries = Array.isArray(parsed) ? parsed : parsed && typeof parsed === 'object' ? [parsed] : []
        for (const entry of entries) console.log(formatLog(entry))
      } catch (error) {
        console.error(`[插件日志] ${error instanceof Error ? error.message : String(error)}`)
      }
      response.writeHead(204)
      response.end()
      return
    }
    const assetMatch = /^\/assets\/([^/]+)\/(.+)$/.exec(pathname)
    if (request.method === 'GET' && assetMatch) {
      serveAsset(request, response, decodeURIComponent(assetMatch[1]), assetMatch[2])
      return
    }
    response.writeHead(404)
    response.end('not found')
  }

  rebuild()

  server = createServer((request, response) => {
    handler(request, response).catch((error) => {
      console.error(error)
      if (!response.headersSent) sendJson(response, 500, { error: String(error) })
      else response.end()
    })
  })
  await new Promise((resolveListen, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolveListen())
  })
  const presence = setInterval(() => {
    if (!connected || Date.now() - lastSeen <= 5000) return
    connected = false
    console.log('Knock 已断开')
  }, 1000)
  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0
  const url = `http://127.0.0.1:${port}`
  writeFileSync(
    sessionFile,
    JSON.stringify({ pluginId, url, token, pid: process.pid, startedAt: Date.now() }, null, 2),
  )
  console.log(`开发服务已启动：${url}`)
  console.log(`会话文件：${sessionFile}`)
  console.log('等待 Knock 连接；保存源码会自动重建。按 Ctrl+C 退出。')

  let watcher = null
  try {
    watcher = watch(root, { recursive: true }, (_event, filename) => {
      if (shouldIgnore(typeof filename === 'string' ? filename : '')) return
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = null
        rebuild()
      }, 150)
    })
    watcher.on('error', () => {})
  } catch {
    console.log('当前平台不支持递归监听，只监听 plugin.json 与 src/ 的变更')
    try {
      watcher = watch(join(root, 'src'), { recursive: true }, () => {
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => {
          timer = null
          rebuild()
        }, 150)
      })
    } catch {}
  }

  function cleanup() {
    if (closing) return
    closing = true
    clearInterval(presence)
    if (timer) clearTimeout(timer)
    try {
      watcher?.close()
    } catch {}
    try {
      server?.close()
    } catch {}
    try {
      if (current) current.cleanup()
    } catch {}
    try {
      const data = JSON.parse(readFileSync(sessionFile, 'utf8'))
      if (data.pid === process.pid) unlinkSync(sessionFile)
    } catch {}
    console.log('开发服务已停止')
  }

  const stop = () => {
    cleanup()
    process.exit(0)
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
  process.on('exit', cleanup)
  return new Promise(() => {})
}
