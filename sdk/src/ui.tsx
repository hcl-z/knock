import {
  Image,
  List as NshList,
  Scroll as NshScroll,
  Text as NshText,
  View as NshView,
  WebView,
  split,
  type ImageProps,
  type ListProps,
  type ScrollProps,
  type TextProps,
  type ViewProps,
  type WebViewProps,
} from 'nsh'
import {
  AlertDialog,
  Button as BaseButton,
  Checkbox as BaseCheckbox,
  ColorArea,
  ColorEyeDropper,
  ColorField,
  ColorPicker,
  ColorSlider,
  ColorSwatch,
  DatePicker,
  Input as BaseInput,
  Select as BaseSelect,
  Switch as BaseSwitch,
  TextView,
  type ButtonProps,
  type CheckboxProps,
  type ColorAreaProps,
  type ColorEyeDropperProps,
  type ColorFieldProps,
  type ColorPickerProps,
  type ColorSliderProps,
  type ColorSwatchProps,
  type DatePickerProps,
  type InputProps,
  type SelectProps,
  type SwitchProps,
  type TextViewProps,
} from 'nsh/base'

export {
  AlertDialog,
  ColorArea,
  ColorEyeDropper,
  ColorField,
  ColorPicker,
  ColorSlider,
  ColorSwatch,
  DatePicker,
  Image,
  NshView as View,
  WebView,
}
export type { ButtonProps, CheckboxProps, ColorAreaProps, ColorEyeDropperProps, ColorFieldProps, ColorPickerProps, ColorSliderProps, ColorSwatchProps, DatePickerProps, ImageProps, InputProps, ListProps, ScrollProps, SelectProps, SwitchProps, TextProps, TextViewProps, ViewProps, WebViewProps }

export const theme = {
  colors: {
    text: '#1d1d1f',
    dim: '#6e6e73',
    faint: '#9a9aa0',
    hairline: '#e5e5ea',
    background: '#ffffff',
    surface: '#f5f5f7',
    accent: '#3b82f6',
    accentText: '#ffffff',
    ok: '#059669',
    err: '#dc2626',
  },
  fontSizes: { sm: 12, md: 14, lg: 16, xl: 20 },
  radii: { sm: 6, md: 10, lg: 14 },
  spacing: { xs: 4, sm: 8, md: 12, lg: 16 },
} as const

export function Scroll(props: ScrollProps) {
  const [own, rest] = split(props, ['style'])
  return <NshScroll {...rest} style={[{ flex: 1 }, own.style]} />
}

export function Text(props: TextProps) {
  const [own, rest] = split(props, ['style', 'children'])
  return (
    <NshText {...rest} style={[{ color: theme.colors.text, fontSize: theme.fontSizes.md }, own.style]}>
      {own.children}
    </NshText>
  )
}

export function List<T>(props: ListProps<T>) {
  const [own, rest] = split(props, ['style'])
  return <NshList {...rest} style={[{ flex: 1 }, own.style]} estimatedItemSize={props.estimatedItemSize ?? 56} />
}

const inputStyle = {
  color: theme.colors.text,
  fontSize: theme.fontSizes.md,
  backgroundColor: theme.colors.background,
  borderWidth: 1,
  borderColor: theme.colors.hairline,
  borderRadius: theme.radii.md,
  paddingHorizontal: 12,
  paddingVertical: 9,
  placeholderColor: theme.colors.faint,
  caretColor: theme.colors.text,
}

export function Input(props: InputProps) {
  const [own, rest] = split(props, ['style'])
  return <BaseInput {...rest} style={[inputStyle, own.style]} />
}

export function TextArea(props: InputProps) {
  const [own, rest] = split(props, ['style'])
  return <BaseInput {...rest} multiline style={[{ ...inputStyle, minHeight: 96 }, own.style]} />
}

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md'
export type ButtonComponentProps = ButtonProps & { variant?: ButtonVariant; size?: ButtonSize }

const buttonColors: Record<ButtonVariant, { backgroundColor: string; color: string; borderColor?: string }> = {
  primary: { backgroundColor: theme.colors.accent, color: theme.colors.accentText },
  secondary: { backgroundColor: theme.colors.background, color: theme.colors.text, borderColor: theme.colors.hairline },
  ghost: { backgroundColor: 'transparent', color: theme.colors.text },
  danger: { backgroundColor: theme.colors.err, color: theme.colors.accentText },
}

function buttonStyle(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md') {
  const colors = buttonColors[variant]
  return {
    paddingHorizontal: size === 'sm' ? 10 : 14,
    paddingVertical: size === 'sm' ? 5 : 8,
    borderRadius: theme.radii.md,
    backgroundColor: colors.backgroundColor,
    ...(colors.borderColor ? { borderWidth: 1, borderColor: colors.borderColor } : {}),
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  }
}

export function Button(props: ButtonComponentProps) {
  const [own, rest] = split(props, ['style', 'children', 'variant', 'size'])
  return (
    <BaseButton {...rest} style={[buttonStyle(own.variant, own.size), own.style]}>
      <NshText style={{ color: buttonColors[own.variant ?? 'secondary'].color, fontSize: own.size === 'sm' ? 12 : 14, fontWeight: 600 }}>
        {own.children}
      </NshText>
    </BaseButton>
  )
}

export function Checkbox(props: CheckboxProps) {
  const [own, rest] = split(props, ['indicator', 'indicatorStyle', 'children', 'checked'])
  return (
    <BaseCheckbox
      {...rest}
      checked={own.checked}
      indicatorStyle={[
        {
          width: 18,
          height: 18,
          borderRadius: 5,
          borderWidth: 1,
          borderColor: own.checked ? theme.colors.accent : theme.colors.hairline,
          backgroundColor: own.checked ? theme.colors.accent : theme.colors.background,
          alignItems: 'center',
          justifyContent: 'center',
        },
        own.indicatorStyle,
      ]}
      indicator={own.indicator ?? <If when={own.checked}><NshText style={{ color: '#ffffff', fontSize: 12, fontWeight: 700 }}>✓</NshText></If>}
    >
      {own.children}
    </BaseCheckbox>
  )
}

export function Switch(props: SwitchProps) {
  const [own, rest] = split(props, ['trackStyle', 'thumbStyle', 'thumbClass', 'children', 'checked'])
  return (
    <BaseSwitch
      {...rest}
      checked={own.checked}
      trackStyle={[
        {
          width: 36,
          height: 20,
          borderRadius: 10,
          backgroundColor: own.checked ? theme.colors.accent : '#d1d1d6',
          padding: 2,
          justifyContent: 'center',
        },
        own.trackStyle,
      ]}
      thumbStyle={[
        {
          width: 16,
          height: 16,
          borderRadius: 8,
          backgroundColor: '#ffffff',
        },
        own.thumbStyle,
      ]}
      thumbClass={own.thumbClass ?? 'checked:translate-x-4 transition-transform'}
    >
      {own.children}
    </BaseSwitch>
  )
}

export function Select(props: SelectProps) {
  const [own, rest] = split(props, ['trigger', 'items', 'value', 'defaultValue', 'placeholder', 'popupStyle', 'itemClass'])
  const label = () => {
    const value = own.value !== undefined ? own.value : own.defaultValue
    const found = (own.items ?? []).find((item) => item.value === value)
    return found?.title ?? own.placeholder ?? '请选择'
  }
  const trigger = own.trigger ?? (
    <NshView
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: theme.radii.md,
        borderWidth: 1,
        borderColor: theme.colors.hairline,
        backgroundColor: theme.colors.background,
      }}
    >
      <NshText style={{ color: theme.colors.text, fontSize: theme.fontSizes.md }}>{label()}</NshText>
      <NshText style={{ color: theme.colors.dim, fontSize: 12 }}>▾</NshText>
    </NshView>
  )
  return (
    <BaseSelect
      {...rest}
      items={own.items}
      value={own.value}
      defaultValue={own.defaultValue}
      placeholder={own.placeholder}
      trigger={trigger}
      popupStyle={[
        {
          backgroundColor: theme.colors.background,
          borderRadius: theme.radii.md,
          padding: 4,
          boxShadow: '0 8px 24px #00000026',
        },
        own.popupStyle,
      ]}
      itemClass={own.itemClass ?? 'px-3 py-2 rounded-md'}
    />
  )
}

export type MarkdownProps = Omit<TextViewProps, 'markdown'> & { source: string }

export function Markdown(props: MarkdownProps) {
  const [own, rest] = split(props, ['source', 'style'])
  return <TextView {...rest} markdown={own.source ?? ''} selectable style={[{ flex: 1 }, own.style]} />
}
