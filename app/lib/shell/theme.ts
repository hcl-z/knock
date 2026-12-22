import { colorScheme } from 'nsh'

export type Palette = {
  glass: string
  field: string
  surface: string
  surfaceStrong: string
  hover: string
  pill: string
  popover: string
  keycap: string
  hairline: string
  text: string
  dim: string
  faint: string
  accent: string
  accentText: string
  accentSoft: string
  ok: string
  okSoft: string
  err: string
  errSoft: string
  onAccent: string
  toast: string
  onToast: string
  toastErr: string
  onToastErr: string
  shadow: string
}

const LIGHT: Palette = {
  glass: '#ffffff6b',
  field: '#ffffffb3',
  surface: '#ffffffcc',
  surfaceStrong: '#ffffffe6',
  hover: '#00000008',
  pill: '#fffffff2',
  popover: '#fbfbfdff',
  keycap: '#ffffff',
  hairline: '#00000014',
  text: '#1d1d1f',
  dim: '#6e6e73',
  faint: '#9a9aa0',
  accent: '#003680',
  accentText: '#003070',
  accentSoft: '#0a66ff1f',
  ok: '#248a3d',
  okSoft: '#248a3d1f',
  err: '#d70015',
  errSoft: '#d700151f',
  onAccent: '#ffffff',
  toast: '#1d1d1f',
  onToast: '#ffffff',
  toastErr: '#d70015',
  onToastErr: '#ffffff',
  shadow: '#0000001f',
}

const DARK: Palette = {
  glass: '#1c1c1e73',
  field: '#ffffff12',
  surface: '#ffffff14',
  surfaceStrong: '#ffffff24',
  hover: '#ffffff0f',
  pill: '#2c2c30f2',
  popover: '#26262a',
  keycap: '#ffffff1f',
  hairline: '#ffffff1a',
  text: '#f5f5f7',
  dim: '#a1a1a6',
  faint: '#7d7d85',
  accent: '#4d94ff',
  accentText: '#c9deff',
  accentSoft: '#4d94ff33',
  ok: '#32d74b',
  okSoft: '#32d74b2b',
  err: '#ff6961',
  errSoft: '#ff69612b',
  onAccent: '#0d0d0f',
  toast: '#f5f5f7',
  onToast: '#1d1d1f',
  toastErr: '#ff6961',
  onToastErr: '#1d1d1f',
  shadow: '#00000059',
}

function pick(key: keyof Palette): string {
  return colorScheme() === 'dark' ? DARK[key] : LIGHT[key]
}

export const C: Palette = {
  get glass() {
    return pick('glass')
  },
  get field() {
    return pick('field')
  },
  get surface() {
    return pick('surface')
  },
  get surfaceStrong() {
    return pick('surfaceStrong')
  },
  get hover() {
    return pick('hover')
  },
  get pill() {
    return pick('pill')
  },
  get popover() {
    return pick('popover')
  },
  get keycap() {
    return pick('keycap')
  },
  get hairline() {
    return pick('hairline')
  },
  get text() {
    return pick('text')
  },
  get dim() {
    return pick('dim')
  },
  get faint() {
    return pick('faint')
  },
  get accent() {
    return pick('accent')
  },
  get accentText() {
    return pick('accentText')
  },
  get accentSoft() {
    return pick('accentSoft')
  },
  get ok() {
    return pick('ok')
  },
  get okSoft() {
    return pick('okSoft')
  },
  get err() {
    return pick('err')
  },
  get errSoft() {
    return pick('errSoft')
  },
  get onAccent() {
    return pick('onAccent')
  },
  get toast() {
    return pick('toast')
  },
  get onToast() {
    return pick('onToast')
  },
  get toastErr() {
    return pick('toastErr')
  },
  get onToastErr() {
    return pick('onToastErr')
  },
  get shadow() {
    return pick('shadow')
  },
}
