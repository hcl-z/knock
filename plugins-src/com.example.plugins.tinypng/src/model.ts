import { ICONS } from './icons'
import { FORMATS } from './formats'

export type Item = {
  id: number
  name: string
  sourcePath: string | null
  bytes: Uint8Array
  mime: string
  size: number
  outputPath: string
  conflict: string
  compressed: number | null
  progress: number
  canceled: boolean
  replaced: boolean
  error: boolean
  msg: string
  previewFailed: boolean
  thumbUrl: string | null
}

export type Batch = {
  date: number
  outputDir: string
  convert: string | null
  started: boolean
  items: Item[]
}

export type NewEntry = { name: string; sourcePath: string | null; bytes: Uint8Array; size: number }
export type ConfirmAction = 'confirm' | 'cancel' | 'close'
export type ButtonKind = 'primary' | 'warning' | 'default'
export type ToastKind = 'success' | 'error' | 'info' | 'warning'

export type DialogButton = { label: string; kind: ButtonKind; onPress: () => void }

export type DialogState = {
  title: string
  consent?: boolean
  message?: string
  lines?: string[]
  buttons: DialogButton[]
  close: () => void
}

export type ToastState = { kind: ToastKind; text: string; id: number }

export type DropEvent = {
  uris: string[]
  mimeTypes: string[]
  pagePosition?: { x: number; y: number }
  files: { file: File | null; name: string; type: string; size: number; status: 'read' | 'tooLarge' }[]
  links: string[]
}

export const COLOR = {
  primary: '#409eff',
  success: '#67c23a',
  warning: '#e6a23c',
  danger: '#f56c6c',
  textPrimary: '#303133',
  textRegular: '#606266',
  textSecondary: '#909399',
  placeholder: '#a8abb2',
  border: '#dcdfe6',
  fillLight: '#f5f7fa',
  fillDark: '#ebedf0',
  activeTab: '#90caf9',
}

export const COMMAND_FORMATS: Record<string, string | null> = {
  compress: null,
  'to-png': 'image/png',
  'to-jpeg': 'image/jpeg',
  'to-webp': 'image/webp',
  'to-avif': 'image/avif',
  'to-jxl': 'image/jxl',
}

export const CONVERT_OPTIONS: { label: string; value: string | null }[] = [
  { label: '原格式', value: null },
  ...FORMATS.map((format) => ({ label: format.label, value: format.mime })),
]

export const TOAST_STYLE: Record<ToastKind, { bg: string; border: string; color: string; icon: string }> = {
  success: { bg: '#f0f9eb', border: '#e1f3d8', color: '#67c23a', icon: ICONS.circle_check },
  error: { bg: '#fef0f0', border: '#fde2e2', color: '#f56c6c', icon: ICONS.circle_x },
  info: { bg: '#f4f4f5', border: '#e9e9eb', color: '#909399', icon: ICONS.info },
  warning: { bg: '#fdf6ec', border: '#faecd8', color: '#e6a23c', icon: ICONS.triangle_alert },
}

export const CONSENT_KEY = 'tinypng-upload-consent'
export const LARGE_BATCH = 20
