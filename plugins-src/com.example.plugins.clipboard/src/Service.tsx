import { Clipboard } from 'nsh'
import { Buffer } from 'buffer'
import {
  MAX_IMAGE_CHARS,
  MAX_TEXT_CHARS,
  loadHistory,
  newClipId,
  saveHistory,
  sortHistory,
  type ClipItem,
} from './store'

const POLL_MS = 600

let busy = false
let lastText: string | null = null
let lastImage: string | null = null
let lastRawImageUrl: string | null = null

async function imageDataUrl(url: string): Promise<string | null> {
  if (url.startsWith('data:')) return url
  try {
    const response = await fetch(url)
    const bytes = new Uint8Array(await response.arrayBuffer())
    const mime = response.headers.get('content-type') || 'image/png'
    return `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`
  } catch {
    return null
  }
}

async function captureText(text: string) {
  if (text === lastText) return
  const stored = text.slice(0, MAX_TEXT_CHARS)
  lastText = text
  lastImage = null
  lastRawImageUrl = null
  const items = await loadHistory()
  const existing = items.find((item) => item.kind === 'text' && item.text === stored)
  let next: ClipItem[]
  if (existing) {
    if (sortHistory(items)[0]?.id === existing.id) return
    next = items.map((item) => (item.id === existing.id ? { ...item, createdAt: Date.now() } : item))
  } else {
    next = [{ id: newClipId(), kind: 'text', text: stored, createdAt: Date.now() }, ...items]
  }
  await saveHistory(next)
}

async function captureImage(rawUrl: string) {
  if (rawUrl === lastRawImageUrl) return
  const dataUrl = await imageDataUrl(rawUrl)
  lastRawImageUrl = rawUrl
  if (!dataUrl || dataUrl.length > MAX_IMAGE_CHARS) {
    lastImage = dataUrl
    lastText = null
    return
  }
  if (dataUrl === lastImage) return
  lastImage = dataUrl
  lastText = null
  const items = await loadHistory()
  const existing = items.find((item) => item.kind === 'image' && item.image === dataUrl)
  let next: ClipItem[]
  if (existing) {
    if (sortHistory(items)[0]?.id === existing.id) return
    next = items.map((item) => (item.id === existing.id ? { ...item, createdAt: Date.now() } : item))
  } else {
    next = [{ id: newClipId(), kind: 'image', image: dataUrl, createdAt: Date.now() }, ...items]
  }
  await saveHistory(next)
}

async function tick() {
  if (busy) return
  busy = true
  try {
    if (await Clipboard.hasImage()) {
      const image = await Clipboard.readImage()
      if (image?.url) await captureImage(image.url)
    } else if (await Clipboard.hasText()) {
      const text = await Clipboard.readText()
      if (text) await captureText(text)
    }
  } catch {}
  busy = false
}

void tick()
setInterval(() => void tick(), POLL_MS)
