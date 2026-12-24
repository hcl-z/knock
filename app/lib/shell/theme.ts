import { colorScheme } from 'nsh'
import type { ViewStyle } from 'nsh'
import { appSettings } from './state'

export type Palette = {
  glass: string
  glassSurface: string
  glassEdge: string
  glassTint: string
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
  switchOn: string
  switchOff: string
  sliderTrack: string
  sliderFill: string
  sliderKnob: string
  sliderKnobShadow: string
  onInvert: string
  warn: string
}

const LIGHT: Palette = {
  glass: '#ffffff59',
  glassSurface: '#ffffff66',
  glassEdge: '#ffffffb3',
  glassTint: '#ffffffd9',
  field: '#ffffffcc',
  card: '#ffffffb3',
  chip: '#0000000d',
  surface: '#ffffffcc',
  surfaceStrong: '#ffffffe6',
  rowActive: '#00000014',
  hover: '#00000008',
  pill: '#fffffff2',
  popover: '#fffffff2',
  keycap: '#ffffff',
  hairline: '#00000014',
  text: '#1c1c1e',
  dim: '#63636b',
  faint: '#686870',
  accent: '#0a63bd',
  accentText: '#0a63bd',
  accentSoft: '#0a63bd14',
  accentBusy: '#8fc2ff',
  dev: '#0f7a3a',
  ok: '#137333',
  okSoft: '#1373331a',
  err: '#bb2d33',
  errSoft: '#fee2e2',
  onAccent: '#ffffff',
  toast: '#1c1c1ed9',
  onToast: '#ffffff',
  toastErr: '#b3252b',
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
  switchOn: '#34c759',
  switchOff: '#00000026',
  sliderTrack: '#0000001f',
  sliderFill: '#1c1c1e73',
  sliderKnob: '#ffffff',
  sliderKnobShadow: '0 1px 2px #00000033, 0 0 0 0.5px #00000026',
  onInvert: '#ffffff',
  warn: '#a15c07',
}

const DARK: Palette = {
  glass: '#1c1c1e73',
  glassSurface: '#2c2c2e80',
  glassEdge: '#ffffff2e',
  glassTint: '#1c1c1ed9',
  field: '#ffffff1f',
  card: '#ffffff17',
  chip: '#ffffff14',
  surface: '#ffffff14',
  surfaceStrong: '#ffffff24',
  rowActive: '#ffffff26',
  hover: '#ffffff0f',
  pill: '#2c2c2ef2',
  popover: '#2c2c2ef2',
  keycap: '#ffffff1f',
  hairline: '#ffffff1a',
  text: '#f5f5f7',
  dim: '#b0b0b8',
  faint: '#acacb4',
  accent: '#69b0ff',
  accentText: '#8abfff',
  accentSoft: '#4da3ff24',
  accentBusy: '#2f6fd0',
  dev: '#4ade80',
  ok: '#4ade80',
  okSoft: '#3fd06a2b',
  err: '#ff9a92',
  errSoft: '#ff8a802b',
  onAccent: '#0d0d0f',
  toast: '#f5f5f7d9',
  onToast: '#1c1c1e',
  toastErr: '#ff9a92',
  onToastErr: '#1c1c1e',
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
  switchOn: '#34c759',
  switchOff: '#ffffff33',
  sliderTrack: '#ffffff33',
  sliderFill: '#f5f5f7b3',
  sliderKnob: '#ffffff',
  sliderKnobShadow: '0 1px 3px #00000066, 0 0 0 0.5px #00000040',
  onInvert: '#0d0d0f',
  warn: '#fbbf24',
}

function darkAppearance(): boolean {
  const preference = appSettings().theme
  if (preference === 'dark') return true
  if (preference === 'light') return false
  return colorScheme() === 'dark'
}

const MATERIAL_KEYS = new Set<keyof Palette>(['glass', 'glassSurface', 'glassEdge', 'glassTint'])

function alphaOf(color: string): number {
  return color.length === 9 ? parseInt(color.slice(7, 9), 16) : 255
}

const LIGHT_GLASS_ALPHA = alphaOf(LIGHT.glass)
const DARK_GLASS_ALPHA = alphaOf(DARK.glass)

function scaledAlpha(color: string, base: number): string {
  if (color.length !== 9 || base === 0) return color
  const scale = appSettings().materialOpacity / ((base / 255) * 100)
  const alpha = Math.min(255, Math.max(0, Math.round(alphaOf(color) * scale)))
  return `${color.slice(0, 7)}${alpha.toString(16).padStart(2, '0')}`
}

function pick(key: keyof Palette): string {
  const dark = darkAppearance()
  const color = dark ? DARK[key] : LIGHT[key]
  return MATERIAL_KEYS.has(key) ? scaledAlpha(color, dark ? DARK_GLASS_ALPHA : LIGHT_GLASS_ALPHA) : color
}

export const C: Palette = {
  get glass() {
    return pick('glass')
  },
  get glassSurface() {
    return pick('glassSurface')
  },
  get glassEdge() {
    return pick('glassEdge')
  },
  get glassTint() {
    return pick('glassTint')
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
  get switchOn() {
    return pick('switchOn')
  },
  get switchOff() {
    return pick('switchOff')
  },
  get sliderTrack() {
    return pick('sliderTrack')
  },
  get sliderFill() {
    return pick('sliderFill')
  },
  get sliderKnob() {
    return pick('sliderKnob')
  },
  get sliderKnobShadow() {
    return pick('sliderKnobShadow')
  },
  get onInvert() {
    return pick('onInvert')
  },
  get warn() {
    return pick('warn')
  },
}

export type GlassMaterial = 'regular' | 'clear'

export function glass(material: GlassMaterial = 'regular', interactive = false): ViewStyle {
  const blur = material === 'clear' ? 'blur(18px) saturate(160%)' : 'blur(32px) saturate(180%)'
  if (!appSettings().glassEffect) return { glassEffect: 'none', backdropFilter: blur }
  const effect =
    material === 'clear'
      ? interactive
        ? ('clear interactive' as const)
        : ('clear' as const)
      : interactive
        ? ('regular interactive' as const)
        : ('regular' as const)
  return {
    glassEffect: effect,
    glassTintColor: pick('glassTint'),
    backdropFilter: blur,
  }
}

const isDark = () => darkAppearance()

export const UC = {
  get capsuleBg() {
    return isDark() ? 'rgba(44,44,46,0.55)' : 'rgba(255,255,255,0.55)'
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
    return isDark() ? '#2563eb' : '#2563eb'
  },
  get blueHover() {
    return '#1d4ed8'
  },
  get blueText() {
    return isDark() ? '#7ab5ff' : '#1d4ed8'
  },
  get blueSoft() {
    return 'rgba(59,130,246,0.15)'
  },
  get green() {
    return isDark() ? '#047857' : '#047857'
  },
  get greenHover() {
    return '#065f46'
  },
  get greenText() {
    return isDark() ? '#34d399' : '#047857'
  },
  get greenSoft() {
    return 'rgba(16,185,129,0.15)'
  },
  get red() {
    return isDark() ? '#ef4444' : '#b91c1c'
  },
  get redText() {
    return isDark() ? '#ff8a80' : '#b91c1c'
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
    return isDark() ? 'rgba(44,44,46,0.60)' : 'rgba(255,255,255,0.60)'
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
