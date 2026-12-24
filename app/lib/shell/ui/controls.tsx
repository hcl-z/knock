import { cleanup, signal, Text, View } from 'nsh'
import type { ViewRef } from 'nsh'
import { Input, Select, Slider } from 'nsh/base'
import { isSecurePreference } from '../../plugins/preferences'
import { renderIcon } from '../../icons'
import { C, glass } from '../theme'
import { apps, hotkeyRecording, showToast } from '../state'
import type { FieldDefinition } from '../types'
import { pickFilePaths, pickFolderPath } from '../native-extras'
import { resumeHotkeys, suspendHotkeys } from '../hotkeys'
import { keycap } from './primitives'

const SELECT_ITEM_CLASS = 'focus:bg-black/10 dark:focus:bg-white/15 selected:font-medium'

function selectPopupStyle() {
  return {
    backgroundColor: C.glassSurface,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: C.glassEdge,
    boxShadow: `0 8px 24px ${C.shadow}`,
    ...glass('regular'),
  }
}

function selectItemStyle() {
  return {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    color: C.text,
    fontSize: 13,
  }
}

export function Toggle(props: { checked: () => boolean; onChange: (value: boolean) => void; label?: string }) {
  const height = 22
  const knob = 18
  return (
    <View
      role="switch"
      accessibilityLabel={props.label}
      accessibilityState={{ checked: props.checked() }}
      onPress={() => props.onChange(!props.checked())}
      activeStyle={{ scale: 0.96 }}
      style={{
        width: 38,
        height,
        borderRadius: height / 2,
        flexShrink: 0,
        backgroundColor: props.checked() ? C.accent : C.switchOff,
        transitionProperty: 'background-color',
        transitionDuration: 160,
      }}
    >
      <View
        style={{
          position: 'absolute',
          top: 2,
          left: 2,
          width: knob,
          height: knob,
          borderRadius: knob / 2,
          backgroundColor: '#ffffff',
          boxShadow: '0 1px 3px #00000040',
          translate: props.checked() ? [16, 0] : [0, 0],
          transitionProperty: 'transform',
          transitionDuration: 160,
          transitionTimingFunction: 'ease-out',
        }}
      />
    </View>
  )
}

export function SliderControl(props: {
  value: () => number
  min: number
  max: number
  step?: number
  label?: string
  onChange: (value: number) => void
  onChangeEnd?: (value: number) => void
}) {
  const rail = 4
  const knob = 20
  return (
    <Slider
      value={props.value()}
      min={props.min}
      max={props.max}
      step={props.step ?? 1}
      accessibilityLabel={props.label}
      onChange={({ value }) => props.onChange(value as number)}
      onChangeEnd={({ value }) => props.onChangeEnd?.(value as number)}
      style={{ flex: 1, minWidth: 0, height: 24, justifyContent: 'center' }}
      trackStyle={{ flex: 1, height: 24, justifyContent: 'center' }}
      indicatorStyle={{ height: rail, borderRadius: rail / 2, backgroundColor: C.sliderTrack }}
      rangeStyle={{ height: rail, borderRadius: rail / 2, backgroundColor: C.sliderFill }}
      thumbStyle={{
        width: knob,
        height: knob,
        borderRadius: knob / 2,
        backgroundColor: C.sliderKnob,
        boxShadow: C.sliderKnobShadow,
      }}
    />
  )
}

export function Segmented<T extends string>(props: {
  value: () => T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 10,
        backgroundColor: C.hover,
        padding: 2,
        gap: 2,
        flexShrink: 0,
      }}
    >
      <Each of={props.options} key={(option) => option.value}>
        {(option) => (
          <View
            role="button"
            accessibilityState={{ selected: props.value() === option().value }}
            onPress={() => props.onChange(option().value)}
            hoverStyle={props.value() === option().value ? undefined : { backgroundColor: C.hover }}
            style={{
              height: 26,
              paddingHorizontal: 12,
              borderRadius: 8,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: props.value() === option().value ? C.card : 'transparent',
              boxShadow: props.value() === option().value ? `0 1px 3px ${C.shadow}` : undefined,
            }}
          >
            <Text
              style={{
                color: props.value() === option().value ? C.text : C.dim,
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              {option().label}
            </Text>
          </View>
        )}
      </Each>
    </View>
  )
}

function modifierLabels(e: { modifiers: { control: boolean; alt: boolean; shift: boolean; platform: boolean } }): string[] {
  const labels: string[] = []
  if (e.modifiers.control) labels.push('⌃')
  if (e.modifiers.alt) labels.push('⌥')
  if (e.modifiers.shift) labels.push('⇧')
  if (e.modifiers.platform) labels.push('⌘')
  return labels
}

function keyLabelOf(e: { key: string; code: string }): string | null {
  const map: Record<string, string> = {
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Enter: '↵',
    Tab: '⇥',
    Comma: ',',
    Period: '.',
    Slash: '/',
    Semicolon: ';',
    Quote: "'",
    Minus: '-',
    Equal: '=',
  }
  if (e.code === 'Space') return 'Space'
  if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3)
  if (/^Digit\d$/.test(e.code)) return e.code.slice(5)
  if (/^F\d{1,2}$/.test(e.code)) return e.code
  if (map[e.code]) return map[e.code]
  if (e.key.length === 1) return e.key.toUpperCase()
  return null
}

let activeHotkeyStop: (() => void) | null = null

export function cancelHotkeyRecording() {
  activeHotkeyStop?.()
}

export function HotkeyRecorder(props: {
  value: () => string[]
  onChange: (keys: string[]) => void
  validate?: (keys: string[]) => string | null
  error?: () => string
  placeholder?: string
  testID?: string
}) {
  const recording = signal(false)
  const mods = signal<string[]>([])
  const inputError = signal('')
  let node: ViewRef | null = null
  let errorTimer: ReturnType<typeof setTimeout> | null = null

  const clearErrorTimer = () => {
    if (errorTimer !== null) {
      clearTimeout(errorTimer)
      errorTimer = null
    }
  }

  const flashError = (message: string) => {
    clearErrorTimer()
    inputError.set(message)
    errorTimer = setTimeout(() => {
      errorTimer = null
      inputError.set('')
    }, 1500)
  }

  const stop = () => {
    const wasRecording = recording()
    clearErrorTimer()
    inputError.set('')
    recording.set(false)
    mods.set([])
    node?.blur()
    if (activeHotkeyStop === stop) activeHotkeyStop = null
    if (wasRecording) {
      hotkeyRecording.set(false)
      resumeHotkeys()
    }
  }

  const start = () => {
    clearErrorTimer()
    inputError.set('')
    mods.set([])
    recording.set(true)
    activeHotkeyStop = stop
    hotkeyRecording.set(true)
    suspendHotkeys()
    node?.focus()
  }

  cleanup(() => {
    clearErrorTimer()
    if (activeHotkeyStop === stop) activeHotkeyStop = null
    if (recording()) stop()
  })

  const errorText = () => inputError() || (recording() ? '' : (props.error?.() ?? ''))
  const errorColor = () => (inputError().includes('已被') || inputError().includes('冲突') ? C.warn : C.err)

  return (
    <View style={{ alignItems: 'flex-end', gap: 4 }}>
      <View
        testID={props.testID}
        ref={(value) => {
          node = value
        }}
        focusable
        captureKeys="all"
        role="button"
        accessibilityLabel={props.value().length > 0 ? props.value().join(' ') : (props.placeholder ?? '录制快捷键')}
        onFocusOut={stop}
        onKeyDown={(event) => {
          if (!recording()) return
          if (event.key === 'Escape') {
            stop()
            return
          }
          const held = modifierLabels(event)
          if ((event.key === 'Backspace' || event.key === 'Delete') && held.length === 0) {
            props.onChange([])
            stop()
            return
          }
          mods.set(held)
          const key = keyLabelOf(event)
          if (!key) return
          if (held.length === 0 && !/^F\d/.test(key)) return
          const candidate = [...held, key]
          const message = props.validate?.(candidate) ?? null
          if (message) {
            flashError(message)
            return
          }
          clearErrorTimer()
          inputError.set('')
          props.onChange(candidate)
          stop()
        }}
        onKeyUp={(event) => {
          if (recording()) mods.set(modifierLabels(event))
        }}
        onPress={() => {
          if (recording()) stop()
          else start()
        }}
        hoverStyle={recording() ? undefined : { backgroundColor: C.hover }}
        style={{
          minHeight: 32,
          minWidth: 116,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 4,
          paddingHorizontal: 8,
          paddingVertical: 4,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: inputError() ? errorColor() : recording() ? C.accent : C.hairline,
          backgroundColor: recording() ? C.accentSoft : C.card,
          flexShrink: 0,
        }}
      >
        <If
          when={recording()}
          else={
            <If
              when={props.value().length > 0}
              else={<Text style={{ color: C.faint, fontSize: 13 }}>{props.placeholder ?? '录制快捷键'}</Text>}
            >
              <Each of={props.value()} key={(key, index) => `${index}:${key}`}>
                {(key) => keycap(key())}
              </Each>
            </If>
          }
        >
          <If
            when={mods().length > 0}
            else={<Text style={{ color: C.accent, fontSize: 12.5 }}>按下新的快捷键…</Text>}
          >
            <Each of={mods()} key={(key, index) => `${index}:${key}`}>
              {(key) => keycap(key())}
            </Each>
          </If>
        </If>
      </View>
      <If when={errorText() !== ''}>
        <Text style={{ color: errorColor(), fontSize: 11 }}>{errorText()}</Text>
      </If>
    </View>
  )
}

export function SelectControl<T extends string>(props: {
  value: () => T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  width?: number
}) {
  const label = () => props.options.find((option) => option.value === props.value())?.label ?? ''
  return (
    <Select
      value={props.value() as string}
      items={props.options.map((option) => ({ value: option.value as string, title: option.label }))}
      onChange={({ value }) => props.onChange(value as T)}
      trigger={
        <View
          style={{
            minWidth: props.width ?? 104,
            height: 32,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            paddingHorizontal: 10,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: C.hairline,
            backgroundColor: C.card,
          }}
        >
          <Text style={{ color: C.text, fontSize: 13 }}>{label()}</Text>
          {renderIcon('chevron-down', 12, C.faint, 1.8)}
        </View>
      }
      popupStyle={selectPopupStyle()}
      itemClass={SELECT_ITEM_CLASS}
      itemStyle={selectItemStyle()}
    />
  )
}

export function SearchField(props: {
  value: () => string
  onChange: (value: string) => void
  placeholder: string
  grow?: boolean
}) {
  return (
    <View
      style={{
        height: 40,
        ...(props.grow ? { flex: 1, minWidth: 0 } : { width: 280, flexShrink: 1, maxWidth: '100%' }),
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        borderRadius: 12,
        backgroundColor: C.hover,
      }}
    >
      {renderIcon('search', 17, C.faint, 1.9)}
      <Input
        autoFocus
        value={props.value()}
        onChange={({ value }) => props.onChange(value)}
        placeholder={props.placeholder}
        style={{
          flex: 1,
          minWidth: 0,
          color: C.text,
          fontSize: 15,
          backgroundColor: 'transparent',
          placeholderColor: C.faint,
          caretColor: C.text,
        }}
      />
      <If when={props.value() !== ''}>
        {keycap('esc', true)}
      </If>
    </View>
  )
}

export function FieldControl(props: {
  definition: FieldDefinition
  value: () => string | boolean
  onChange: (value: string | boolean) => void
  autoFocus?: boolean
  onSubmit?: () => void
}) {
  const definition = props.definition
  const label = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Text style={{ color: C.text, fontSize: 14, fontWeight: 500 }}>{definition.title}</Text>
      {definition.required ? <Text style={{ color: C.err, fontSize: 11 }}>必填</Text> : null}
      {isSecurePreference(definition) ? <Text style={{ color: C.faint, fontSize: 11 }}>安全存储</Text> : null}
    </View>
  )
  const description = definition.description ? (
    <Text style={{ color: C.dim, fontSize: 12.5, lineHeight: 17 }}>{definition.description}</Text>
  ) : null
  if (definition.type === 'checkbox') {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 4 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          {label}
          {description}
        </View>
        <Toggle
          label={definition.title}
          checked={() => props.value() === true}
          onChange={(value) => props.onChange(value)}
        />
      </View>
    )
  }
  if (definition.type === 'dropdown') {
    const options = definition.data ?? []
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          {label}
          {description}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6, flexShrink: 0 }}>
          <Each of={options} key={(item) => item.value}>
            {(item) => (
              <View
                onPress={() => props.onChange(item().value)}
                style={{
                  paddingHorizontal: 11,
                  paddingVertical: 5,
                  borderRadius: 8,
                  backgroundColor: props.value() === item().value ? C.accent : C.card,
                }}
              >
                <Text style={{ color: props.value() === item().value ? C.onAccent : C.text, fontSize: 13 }}>
                  {item().title}
                </Text>
              </View>
            )}
          </Each>
        </View>
      </View>
    )
  }
  if (definition.type === 'appPicker') {
    const currentValue = () => String(props.value() ?? '')
    const items = () => apps().slice(0, 200).map((app) => ({ value: app.path, title: app.name }))
    const currentTitle = () => {
      const current = currentValue()
      const found = apps().find((app) => app.path === current)
      return found?.name ?? (current || '选择应用…')
    }
    return (
      <View style={{ gap: 6 }}>
        {label}
        {description}
        <Select
          value={currentValue() || null}
          items={items()}
          onChange={({ value }) => props.onChange(value ?? '')}
          trigger={
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                paddingHorizontal: 11,
                paddingVertical: 8,
                borderRadius: 10,
                backgroundColor: C.field,
              }}
            >
              <Text style={{ color: C.text, fontSize: 14 }}>{currentTitle()}</Text>
              {renderIcon('chevron-down', 12, C.faint, 1.8)}
            </View>
          }
          popupStyle={selectPopupStyle()}
          itemClass={SELECT_ITEM_CLASS}
          itemStyle={selectItemStyle()}
        />
      </View>
    )
  }
  const pickPath = async () => {
    try {
      const path = definition.type === 'directory' ? await pickFolderPath() : ((await pickFilePaths({ multiple: false }))[0] ?? null)
      if (path) props.onChange(path)
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), 'err')
    }
  }
  const pickable = definition.type === 'file' || definition.type === 'directory'
  return (
    <View style={{ gap: 6 }}>
      {label}
      {description}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Input
          autoFocus={props.autoFocus}
          masked={definition.type === 'password'}
          value={String(props.value() ?? '')}
          onChange={({ value }) => props.onChange(value)}
          onSubmit={() => props.onSubmit?.()}
          placeholder={
            definition.placeholder ?? (definition.type === 'file' ? '文件路径' : definition.type === 'directory' ? '目录路径' : '')
          }
          style={{
            flex: 1,
            color: C.text,
            fontSize: 14,
            backgroundColor: C.field,
            borderRadius: 10,
            paddingHorizontal: 11,
            paddingVertical: 8,
            placeholderColor: C.faint,
            caretColor: C.text,
          }}
        />
        <If when={pickable}>
          <View
            onPress={() => void pickPath()}
            style={{ paddingHorizontal: 11, paddingVertical: 8, borderRadius: 10, backgroundColor: C.field }}
          >
            <Text style={{ color: C.text, fontSize: 13 }}>选择…</Text>
          </View>
        </If>
      </View>
    </View>
  )
}
