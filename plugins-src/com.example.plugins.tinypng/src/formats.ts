export type ImageFormat = { mime: string; exts: string[]; label: string }

export const FORMATS: ImageFormat[] = [
  { mime: 'image/png', exts: ['png'], label: 'PNG' },
  { mime: 'image/jpeg', exts: ['jpg', 'jpeg'], label: 'JPEG' },
  { mime: 'image/webp', exts: ['webp'], label: 'WebP' },
  { mime: 'image/avif', exts: ['avif'], label: 'AVIF' },
  { mime: 'image/jxl', exts: ['jxl'], label: 'JXL' },
]

export const IMAGE_EXTENSIONS = FORMATS.flatMap((format) => format.exts)
export const imageReg = /\.(png|jpg|jpeg|webp|avif|jxl)$/i

const EXT_MIME: Record<string, string> = Object.fromEntries(
  FORMATS.flatMap((format) => format.exts.map((ext) => [ext, format.mime])),
)

export const MIME_EXT: Record<string, string> = Object.fromEntries(
  FORMATS.map((format) => [format.mime, `.${format.exts[0]}`]),
)

export function mimeOf(file: string): string | undefined {
  const ext = file.split('.').pop()
  return ext ? EXT_MIME[ext.toLowerCase()] : undefined
}

export function resolveTargets(
  names: string[],
  convert: string | null,
): { targets: string[]; conflicts: Map<number, string> } {
  const ext = convert ? MIME_EXT[convert] : undefined
  if (!ext) return { targets: names, conflicts: new Map() }
  const claimed = new Map<string, number>()
  const targets: string[] = []
  const conflicts = new Map<number, string>()
  names.forEach((name, i) => {
    const target = name.toLowerCase().endsWith(ext) ? name : name.replace(/\.[^./\\]+$/, '') + ext
    const key = target.toLowerCase()
    const prev = claimed.get(key)
    if (prev === undefined) {
      claimed.set(key, i)
      targets.push(target)
    } else {
      conflicts.set(i, `与 ${names[prev]} 的产物同名（${target}）`)
      targets.push('')
    }
  })
  return { targets, conflicts }
}

export function formatBytes(bytes: number): string {
  const sign = bytes < 0 ? '-' : ''
  const n = Math.abs(bytes)
  if (n === 0) return '0B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB']
  const i = Math.floor(Math.log(n) / Math.log(k))
  return `${sign}${(n / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`
}
