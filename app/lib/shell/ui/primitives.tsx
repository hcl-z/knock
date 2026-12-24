import { Image, Text, View } from 'nsh'
import type { JSX } from 'nsh'
import type { LoadedPlugin } from '../../plugins/loader'
import type { MarketPlugin } from '../../plugins/market'
import { renderIcon, type IconName } from '../../icons'
import { resolvePluginIcon } from '../plugin-icons'
import { C } from '../theme'

export function iconView(name: IconName, size = 16, color?: string) {
  return (
    <View
      style={{
        width: 28,
        height: 28,
        borderRadius: 8,
        backgroundColor: C.card,
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: `0 1px 2px ${C.shadow}`,
      }}
    >
      {renderIcon(name, size, color ?? C.text)}
    </View>
  )
}

export function pluginIcon(plugin: LoadedPlugin | null, icon: string | null | undefined) {
  const spec = resolvePluginIcon(plugin, icon)
  if (spec.kind === 'icon') return iconView(spec.name)
  if (spec.kind === 'image') {
    return (
      <View style={{ width: 28, height: 28, borderRadius: 8, overflow: 'hidden', backgroundColor: C.card }}>
        <Image src={spec.src} style={{ width: 28, height: 28, objectFit: 'cover' }} />
      </View>
    )
  }
  return (
    <View
      style={{
        width: 28,
        height: 28,
        borderRadius: 8,
        backgroundColor: C.card,
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: `0 1px 2px ${C.shadow}`,
      }}
    >
      <Text style={{ color: C.text, fontSize: 14, fontWeight: 600 }}>{spec.text}</Text>
    </View>
  )
}

const GRADIENTS = [
  'linear-gradient(135deg, #38bdf8, #2563eb)',
  'linear-gradient(135deg, #34d399, #0d9488)',
  'linear-gradient(135deg, #fb923c, #e11d48)',
  'linear-gradient(135deg, #a78bfa, #c026d3)',
  'linear-gradient(135deg, #facc15, #f59e0b)',
  'linear-gradient(135deg, #22d3ee, #4f46e5)',
  'linear-gradient(135deg, #f87171, #dc2626)',
  'linear-gradient(135deg, #71717a, #18181b)',
]

export function gradientFor(id: string): string {
  const lower = id.toLowerCase()
  if (lower.includes('clipboard')) return 'linear-gradient(135deg, #38bdf8, #2563eb)'
  if (lower.includes('tinypng')) return 'linear-gradient(135deg, #34d399, #0d9488)'
  if (lower.includes('screen') || lower.includes('colorpick')) return 'linear-gradient(135deg, #fb923c, #e11d48)'
  if (lower.includes('json')) return 'linear-gradient(135deg, #71717a, #18181b)'
  let hash = 0
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) | 0
  return GRADIENTS[Math.abs(hash) % GRADIENTS.length]
}

export function PluginIconTile(props: {
  plugin: LoadedPlugin | null
  icon: string | null | undefined
  size: number
  gradient?: boolean
  id?: string
}) {
  const spec = resolvePluginIcon(props.plugin, props.icon)
  const radius = Math.round(props.size * 0.26)
  const base = props.gradient
    ? {
        backgroundImage: gradientFor(props.id ?? props.icon ?? 'plugin'),
        color: '#ffffff',
      }
    : {
        backgroundColor: C.card,
        boxShadow: `0 1px 3px ${C.shadow}`,
      }
  const iconColor = props.gradient ? '#ffffff' : C.text
  return (
    <View
      style={{
        width: props.size,
        height: props.size,
        borderRadius: radius,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        overflow: 'hidden',
        ...base,
      }}
    >
      <If
        when={spec.kind === 'image'}
        else={
          <If
            when={spec.kind === 'icon'}
            else={
              <Text style={{ color: iconColor, fontSize: Math.round(props.size * 0.52), fontWeight: 600 }}>
                {spec.kind === 'glyph' ? spec.text : '?'}
              </Text>
            }
          >
            {renderIcon(spec.kind === 'icon' ? spec.name : 'puzzle', Math.round(props.size * 0.52), iconColor, 1.8)}
          </If>
        }
      >
        <Image
          src={spec.kind === 'image' ? spec.src : ''}
          style={{ width: props.size, height: props.size, objectFit: 'cover' }}
        />
      </If>
    </View>
  )
}

export function MarketIconTile(props: { entry: MarketPlugin; size: number }) {
  return <PluginIconTile plugin={null} icon={props.entry.icon ?? null} size={props.size} gradient id={props.entry.id} />
}

export function keycap(key: string, small?: boolean) {
  const height = small ? 20 : 22
  return (
    <View
      style={{
        height,
        minWidth: height,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: C.hairline,
        backgroundColor: C.card,
        paddingHorizontal: small ? 4 : 5,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: C.dim, fontSize: small ? 10 : 11, lineHeight: small ? 12 : 13 }}>{key}</Text>
    </View>
  )
}

export function Keys(props: { keys: string[]; small?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Each of={props.keys} key={(key, index) => `${index}:${key}`}>
        {(key) => keycap(key(), props.small)}
      </Each>
    </View>
  )
}

export function BackButton(props: { onPress: () => void }) {
  return (
    <View
      role="button"
      onPress={props.onPress}
      hoverStyle={{ backgroundColor: C.card }}
      activeStyle={{ scale: 0.95 }}
      accessibilityLabel="返回 Esc"
      style={{
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        borderWidth: 1,
        borderColor: C.hairline,
        backgroundColor: C.card,
        boxShadow: `0 1px 3px ${C.shadow}`,
      }}
    >
      {renderIcon('chevron-left', 18, C.text, 2)}
    </View>
  )
}

export function PageHeader(props: {
  title: string
  crumb?: string
  onBack?: () => void
  right?: JSX.Element | null
  meta?: string
}) {
  return (
    <View style={{ height: 72, flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20 }}>
      <If when={props.onBack !== undefined}>
        <BackButton onPress={props.onBack ?? (() => {})} />
      </If>
      <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <If when={Boolean(props.crumb)}>
          <Text style={{ color: C.faint, fontSize: 15, flexShrink: 0 }}>{`${props.crumb ?? ''} /`}</Text>
        </If>
        <Text
          style={{
            flexShrink: 1,
            minWidth: 0,
            color: C.text,
            fontSize: 20,
            fontWeight: 600,
            letterSpacing: -0.2,
            numberOfLines: 1,
            textOverflow: 'ellipsis',
          }}
        >
          {props.title}
        </Text>
      </View>
      <If when={props.meta !== undefined}>
        <Text style={{ color: C.faint, fontSize: 12, flexShrink: 0 }}>{props.meta ?? ''}</Text>
      </If>
      {props.right ?? null}
    </View>
  )
}

export function DevLabel() {
  return <Text style={{ color: C.dev, fontSize: 11, fontWeight: 600, flexShrink: 0 }}>开发中</Text>
}

export function DevDot() {
  return (
    <View
      style={{
        position: 'absolute',
        top: -2,
        right: -2,
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: C.dev,
        borderWidth: 2,
        borderColor: C.card,
      }}
    />
  )
}

export function ViewHeader(props: { title: string; meta: string; onBack: () => void }) {
  return <PageHeader title={props.title} meta={props.meta} onBack={props.onBack} />
}

export function ActionButton(props: { label: string; primary?: boolean; danger?: boolean; onPress: () => void }) {
  return (
    <View
      onPress={props.onPress}
      hoverStyle={{ opacity: 0.78 }}
      activeStyle={{ scale: 0.97 }}
      accessibilityLabel={props.label}
      role="button"
      style={{
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: props.primary ? C.accent : props.danger ? C.errSoft : C.field,
      }}
    >
      <Text
        style={{
          color: props.primary ? C.onAccent : props.danger ? C.err : C.text,
          fontSize: 13,
          fontWeight: props.primary ? 600 : 500,
        }}
      >
        {props.label}
      </Text>
    </View>
  )
}
