import type { JSX } from 'nsh'
import { Icon } from 'nsh-icon'
import {
  ArrowLeft,
  ArrowRightLeft,
  Braces,
  ChartColumn,
  Check,
  CircleCheck,
  CircleX,
  ClipboardList,
  Clock,
  CloudUpload,
  Copy,
  File as FileIcon,
  FileSearch,
  FlaskConical,
  Folder,
  Image as ImageIcon,
  Info,
  Menu,
  Puzzle,
  RefreshCw,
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

export function renderIcon(name: IconName, size = 16, color = '#1d1d1f'): JSX.Element {
  return <Icon icon={ICONS[name]} size={size} class={`text-[color:${color}]`} />
}
