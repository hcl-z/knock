import { colorScheme } from 'nsh'

export type Palette = {
  glass: string
  field: string
  card: string
  chip: string
  surface: string
  surfaceStrong: string
  rowActive: string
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
  accentBusy: string
  dev: string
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
  updateBlueBg: string
  updateBlue: string
  updateBlueBtn: string
  updateText: string
  updatePill: string
  updateGreen: string
  updateGreenBtn: string
  updateGreenBtnText: string
  updateClose: string
  updateTrack: string
  updateSpinner: string
}

const LIGHT: Palette = {
  glass: '#ffffff59',
  field: '#ffffffcc',
  card: '#ffffffb3',
  chip: '#0000000d',
  surface: '#ffffffcc',
  surfaceStrong: '#ffffffe6',
  rowActive: '#ffffffd9',
  hover: '#00000008',
  pill: '#fffffff2',
  popover: '#fffffff2',
  keycap: '#ffffff',
  hairline: '#00000014',
  text: '#1d1d1f',
  dim: '#6e6e73',
  faint: '#9a9aa0',
  accent: '#3b82f6',
  accentText: '#3b82f6',
  accentSoft: '#3b82f61a',
  accentBusy: '#a0cfff',
  dev: '#16a34a',
  ok: '#059669',
  okSoft: '#0596691a',
  err: '#dc2626',
  errSoft: '#fee2e2',
  onAccent: '#ffffff',
  toast: '#1d1d1f',
  onToast: '#ffffff',
  toastErr: '#dc2626',
  onToastErr: '#ffffff',
  shadow: '#0000001f',
  updateBlueBg: '#d6e8fd',
  updateBlue: '#0054f4',
  updateBlueBtn: '#c6d9ee',
  updateText: '#1c1c1e',
  updatePill: '#fbfbfd',
  updateGreen: '#17753e',
  updateGreenBtn: '#d6e6da',
  updateGreenBtnText: '#1c713a',
  updateClose: '#e8e8eb',
  updateTrack: '#a9c9f7',
  updateSpinner: '#7c8aa0',
}

const DARK: Palette = {
  glass: '#1c1c1e73',
  field: '#ffffff1f',
  card: '#ffffff17',
  chip: '#ffffff14',
  surface: '#ffffff14',
  surfaceStrong: '#ffffff24',
  rowActive: '#ffffff24',
  hover: '#ffffff0f',
  pill: '#2c2c30f2',
  popover: '#2c2c30f2',
  keycap: '#ffffff1f',
  hairline: '#ffffff1a',
  text: '#f5f5f7',
  dim: '#a1a1a6',
  faint: '#7d7d85',
  accent: '#4d94ff',
  accentText: '#8ab8ff',
  accentSoft: '#4d94ff33',
  accentBusy: '#2f6fd0',
  dev: '#4ade80',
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
  updateBlueBg: '#16273c',
  updateBlue: '#6ea8ff',
  updateBlueBtn: '#243a54',
  updateText: '#f5f5f7',
  updatePill: '#2a2c31',
  updateGreen: '#4ade80',
  updateGreenBtn: '#1f3527',
  updateGreenBtnText: '#7ee2a0',
  updateClose: '#3a3c42',
  updateTrack: '#2f4a6e',
  updateSpinner: '#9aa5b8',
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
  get card() {
    return pick('card')
  },
  get chip() {
    return pick('chip')
  },
  get surface() {
    return pick('surface')
  },
  get surfaceStrong() {
    return pick('surfaceStrong')
  },
  get rowActive() {
    return pick('rowActive')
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
  get accentBusy() {
    return pick('accentBusy')
  },
  get dev() {
    return pick('dev')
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
  get updateBlueBg() {
    return pick('updateBlueBg')
  },
  get updateBlue() {
    return pick('updateBlue')
  },
  get updateBlueBtn() {
    return pick('updateBlueBtn')
  },
  get updateText() {
    return pick('updateText')
  },
  get updatePill() {
    return pick('updatePill')
  },
  get updateGreen() {
    return pick('updateGreen')
  },
  get updateGreenBtn() {
    return pick('updateGreenBtn')
  },
  get updateGreenBtnText() {
    return pick('updateGreenBtnText')
  },
  get updateClose() {
    return pick('updateClose')
  },
  get updateTrack() {
    return pick('updateTrack')
  },
  get updateSpinner() {
    return pick('updateSpinner')
  },
}

const isDark = () => colorScheme() === 'dark'

export const UC = {
  get capsuleBg() {
    return isDark() ? 'rgba(38,38,38,0.85)' : 'rgba(255,255,255,0.85)'
  },
  get capsuleBorder() {
    return isDark() ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)'
  },
  get capsuleShadow() {
    return isDark() ? 'rgba(0,0,0,0.5)' : 'rgba(0,0,0,0.10)'
  },
  get fill() {
    return isDark() ? 'rgba(96,165,250,0.18)' : 'rgba(59,130,246,0.14)'
  },
  get ringTrack() {
    return 'rgba(59,130,246,0.2)'
  },
  get ringArc() {
    return '#3b82f6'
  },
  get blue() {
    return '#3b82f6'
  },
  get blueHover() {
    return '#2563eb'
  },
  get blueText() {
    return isDark() ? '#60a5fa' : '#2563eb'
  },
  get blueSoft() {
    return 'rgba(59,130,246,0.15)'
  },
  get green() {
    return '#10b981'
  },
  get greenHover() {
    return '#059669'
  },
  get greenText() {
    return isDark() ? '#34d399' : '#059669'
  },
  get greenSoft() {
    return 'rgba(16,185,129,0.15)'
  },
  get red() {
    return '#ef4444'
  },
  get redText() {
    return isDark() ? '#f87171' : '#dc2626'
  },
  get redSoft() {
    return 'rgba(239,68,68,0.15)'
  },
  get neutralSoft() {
    return isDark() ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.05)'
  },
  get neutralText() {
    return isDark() ? '#d4d4d4' : '#525252'
  },
  get title() {
    return isDark() ? '#f5f5f5' : '#171717'
  },
  get sub() {
    return isDark() ? '#a3a3a3' : '#737373'
  },
  get icon() {
    return isDark() ? '#a3a3a3' : '#737373'
  },
  get iconHover() {
    return isDark() ? '#ffffff' : '#171717'
  },
  get hoverSoft() {
    return isDark() ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.05)'
  },
  get hintBg() {
    return isDark() ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.25)'
  },
  get darkBtn() {
    return isDark() ? '#ffffff' : '#171717'
  },
  get darkBtnHover() {
    return isDark() ? '#e5e5e5' : '#262626'
  },
  get darkBtnText() {
    return isDark() ? '#171717' : '#ffffff'
  },
  get popoverBg() {
    return isDark() ? 'rgba(38,38,38,0.90)' : 'rgba(255,255,255,0.90)'
  },
  get popoverBorder() {
    return isDark() ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.05)'
  },
  get popoverShadow() {
    return isDark() ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.18)'
  },
  get notesText() {
    return isDark() ? '#d4d4d4' : '#404040'
  },
  get white() {
    return '#ffffff'
  },
  get barBg() {
    return isDark() ? '#262626' : '#ffffff'
  },
  get kbdBorder() {
    return isDark() ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.10)'
  },
  get kbdBg() {
    return isDark() ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.7)'
  },
}
