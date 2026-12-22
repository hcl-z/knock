import type { JSX } from 'nsh'
import { Icon } from 'nsh-icon'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRightLeft,
  ArrowUp,
  Braces,
  ChartColumn,
  Check,
  ChevronUp,
  CircleCheck,
  CircleX,
  ClipboardList,
  Clock,
  CloudUpload,
  Copy,
  Download,
  File as FileIcon,
  FileSearch,
  FlaskConical,
  Folder,
  Image as ImageIcon,
  Info,
  Loader,
  Loader2,
  Menu,
  Puzzle,
  RefreshCw,
  RotateCw,
  Search,
  Settings,
  Shield,
  Store,
  TriangleAlert,
  X,
} from 'nsh-icon-lucide'

export const ICONS = {
  search: Search,
  settings: Settings,
  puzzle: Puzzle,
  'chart-column': ChartColumn,
  info: Info,
  check: Check,
  'arrow-left': ArrowLeft,
  menu: Menu,
  x: X,
  'cloud-upload': CloudUpload,
  'circle-x': CircleX,
  'clipboard-list': ClipboardList,
  'file': FileIcon,
  'folder': Folder,
  'file-search': FileSearch,
  copy: Copy,
  download: Download,
  loader: Loader,
  'loader-2': Loader2,
  'arrow-up': ArrowUp,
  'chevron-up': ChevronUp,
  'rotate-cw': RotateCw,
  'alert-circle': AlertCircle,
  'arrow-right-left': ArrowRightLeft,
  'refresh-cw': RefreshCw,
  'circle-check': CircleCheck,
  'triangle-alert': TriangleAlert,
  image: ImageIcon,
  braces: Braces,
  clock: Clock,
  'flask-conical': FlaskConical,
  shield: Shield,
  store: Store,
} as const

export type IconName = keyof typeof ICONS

const EMOJI_ICONS: Record<string, IconName> = {
  '🖼': 'image',
  '{}': 'braces',
  '{ }': 'braces',
  '🧩': 'puzzle',
  '🧪': 'flask-conical',
  '🕒': 'clock',
}

export function iconNameOf(value: string): IconName | null {
  if (value.startsWith('lucide:')) {
    const name = value.slice('lucide:'.length) as IconName
    return name in ICONS ? name : null
  }
  return EMOJI_ICONS[value] ?? null
}

export function renderIcon(name: IconName, size = 16, color: string | null = '#1d1d1f', strokeWidth?: number): JSX.Element {
  if (color === null) return <Icon icon={ICONS[name]} size={size} strokeWidth={strokeWidth} />
  return <Icon icon={ICONS[name]} size={size} strokeWidth={strokeWidth} class={`text-[color:${color}]`} />
}
