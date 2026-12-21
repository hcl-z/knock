const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

export type CompressResult = { bytes: Uint8Array; size: number; type: string }

export type CompressOptions = {
  bytes: Uint8Array
  mime: string
  convert: string | null
  signal: AbortSignal
  onProgress: (progress: number) => void
}

type StoreResponse = { key?: string; size?: number; error?: string; message?: string }
type ProcessResponse = { size?: number; type?: string; url?: string; error?: string; message?: string }

async function readJson<T>(response: Response): Promise<T | null> {
  let text = ''
  try {
    text = await response.text()
  } catch {
    return null
  }
  try {
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

function failure(data: { error?: string; message?: string } | null, fallback: string): string {
  return data?.message || data?.error || fallback
}

async function download(response: Response, total: number, onProgress: (progress: number) => void): Promise<Uint8Array> {
  const reader = response.body?.getReader()
  if (!reader) {
    const data = await response.bytes()
    onProgress(1)
    return data
  }
  const chunks: Uint8Array[] = []
  let received = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        chunks.push(value)
        received += value.length
        if (total > 0) onProgress(Math.min(received / total, 1))
      }
    }
  } finally {
    try {
      reader.releaseLock()
    } catch {}
  }
  const out = new Uint8Array(received)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.length
  }
  onProgress(1)
  return out
}

export async function compressImage(options: CompressOptions): Promise<CompressResult> {
  const { bytes, mime, convert, signal, onProgress } = options
  onProgress(0.02)
  const storeRes = await fetch('https://tinypng.com/backend/opt/store', {
    method: 'POST',
    headers: { 'Content-Type': 'image/png', 'User-Agent': USER_AGENT },
    body: bytes,
    signal,
  })
  const stored = await readJson<StoreResponse>(storeRes)
  if (!storeRes.ok || !stored?.key) {
    throw new Error(failure(stored, `上传失败：HTTP ${storeRes.status}`))
  }
  onProgress(0.4)
  const payload: Record<string, unknown> = {
    key: stored.key,
    originalType: mime || 'application/octet-stream',
    originalSize: stored.size ?? bytes.length,
  }
  if (convert && convert !== mime) payload.convert = { type: convert }
  const processRes = await fetch('https://tinypng.com/backend/opt/process', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': USER_AGENT },
    body: JSON.stringify(payload),
    signal,
  })
  const processed = await readJson<ProcessResponse>(processRes)
  if (!processRes.ok || !processed?.url) {
    throw new Error(failure(processed, `压缩失败：HTTP ${processRes.status}`))
  }
  onProgress(0.5)
  const downloadRes = await fetch(processed.url, { headers: { 'User-Agent': USER_AGENT }, signal })
  if (!downloadRes.ok) throw new Error(`下载压缩结果失败：HTTP ${downloadRes.status}`)
  const total = Number(processed.size ?? downloadRes.headers.get('Content-Length') ?? 0)
  const result = await download(downloadRes, total, (progress) => onProgress(0.5 + progress * 0.5))
  return {
    bytes: result,
    size: processed.size ?? result.length,
    type: processed.type || convert || mime,
  }
}
