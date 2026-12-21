import { Clipboard, host } from 'nsh'
import { ok, report, thrownError } from './protocol'

function pathFromFileUrl(url: string): string | null {
  if (!url.startsWith('file://')) return null
  const raw = url.slice('file://'.length)
  try {
    if (raw.startsWith('/')) return decodeURIComponent(raw)
    const slash = raw.indexOf('/')
    if (slash < 0) return decodeURIComponent(raw)
    const host = decodeURIComponent(raw.slice(0, slash))
    const path = decodeURIComponent(raw.slice(slash))
    if (host === 'localhost') return path
    return `//${host}${path}`
  } catch {
    return raw
  }
}

export async function copyText(text: string): Promise<void> {
  try {
    await Clipboard.writeText(text)
  } catch (error) {
    throw thrownError(error)
  }
}

export async function copyImage(image: string): Promise<void> {
  try {
    await Clipboard.writeImage(image)
  } catch (error) {
    throw thrownError(error)
  }
}

export async function copyFiles(paths: string[]): Promise<void> {
  try {
    await host.call('clipboard.writeFiles', { paths })
  } catch (error) {
    throw thrownError(error)
  }
}

export async function readText(): Promise<string> {
  try {
    return await Clipboard.readText()
  } catch (error) {
    throw thrownError(error)
  }
}

export async function readImage(): Promise<{ url: string; size: { width: number; height: number } } | null> {
  try {
    return await Clipboard.readImage()
  } catch (error) {
    throw thrownError(error)
  }
}

export async function readFiles(): Promise<string[]> {
  try {
    const urls = await Clipboard.readFiles()
    return urls.map((url) => pathFromFileUrl(url)).filter((path): path is string => typeof path === 'string')
  } catch (error) {
    throw thrownError(error)
  }
}

export type PasteContent = string | { text?: string; image?: string; files?: string[] }

export async function paste(content?: PasteContent, options: { closeLauncher?: boolean } = {}): Promise<void> {
  if (content !== undefined) {
    if (typeof content === 'string') {
      await copyText(content)
    } else if (content.files?.length) {
      await copyFiles(content.files)
    } else if (content.image) {
      await copyImage(content.image)
    } else if (content.text !== undefined) {
      await copyText(content.text)
    }
  }
  if (options.closeLauncher === false) {
    await report(ok(null, { toast: { text: '已复制' } }))
    return
  }
  await report(ok(null, { paste: true }))
}
