const IMAGE_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  heic: 'image/heic',
  avif: 'image/avif',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  jxl: 'image/jxl',
}

export function pathFromFileUrl(uri: string): string {
  try {
    return decodeURIComponent(new URL(uri).pathname)
  } catch {
    return uri.startsWith('/') ? uri : ''
  }
}

export function imageTypeOf(name: string): string | undefined {
  const match = /\.([a-z0-9]+)$/i.exec(name)
  if (!match) return undefined
  return IMAGE_MIME[match[1].toLowerCase()]
}

export function shortenHome(path: string): string {
  return path.replace(/^\/(Users|home)\/[^/]+/, '~')
}

export function folderName(path: string): string {
  const normalized = path.replace(/\/+$/, '')
  const cut = normalized.lastIndexOf('/')
  if (cut <= 0) return ''
  return normalized.slice(0, cut).split('/').filter(Boolean).pop() ?? ''
}
