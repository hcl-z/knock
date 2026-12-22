import { Image, List, Text, View } from 'nsh'
import { Icon } from 'nsh-icon'
import { ICONS, renderIcon } from '../icons'
import { C } from './theme'
import { refs, selected } from './state'
import { items, runRow } from './commands'
import type { ListItem } from './types'

function RowIcon(item: () => ListItem) {
  return (
    <If
      when={item().iconImage !== null}
      else={
        <If
          when={item().iconName !== null}
          else={
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                backgroundColor: C.field,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: C.text, fontSize: 13, fontWeight: 600 }}>{item().glyph}</Text>
            </View>
          }
        >
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              backgroundColor: C.field,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon icon={ICONS[item().iconName ?? 'settings']} size={16} class={`text-[color:${C.text}]`} />
          </View>
        </If>
      }
    >
      <Image src={item().iconImage ?? ''} style={{ width: 28, height: 28, borderRadius: 7 }} />
    </If>
  )
}

export function ResultCell(item: () => ListItem) {
  const active = () => selected() === item().index
  return (
    <If
      when={item().row === null}
      else={
        <View
          onPress={() => {
            const value = item()
            if (!value.row) return
            selected.set(value.index)
            runRow(value.row)
          }}
          hoverStyle={{ backgroundColor: C.hover }}
          activeStyle={{ backgroundColor: C.surface }}
          accessibilityLabel={item().title}
          role="button"
          accessibilityState={{ selected: active() }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingHorizontal: 10,
            paddingVertical: 8,
            borderRadius: 10,
            backgroundColor: active() ? C.surfaceStrong : 'transparent',
          }}
        >
          {RowIcon(item)}
          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text style={{ color: C.text, fontSize: 14.5, flexShrink: 0 }}>{item().title}</Text>
            <If when={item().subtitle !== null}>
              <Text
                style={{ flex: 1, minWidth: 0, color: C.dim, fontSize: 12.5, numberOfLines: 1, textOverflow: 'ellipsis' }}
              >
                {item().subtitle}
              </Text>
            </If>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 3, flexShrink: 0, width: 220 }}>
            <If when={item().source !== ''}>
              <Text style={{ color: C.faint, fontSize: 11.5, numberOfLines: 1 }}>{item().source}</Text>
            </If>
            <If when={item().permissions !== null}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  maxWidth: 220,
                  paddingHorizontal: 6,
                  paddingVertical: 1,
                  borderRadius: 5,
                  backgroundColor: C.field,
                }}
              >
                {renderIcon('shield', 10, C.faint)}
                <Text style={{ flexShrink: 1, color: C.dim, fontSize: 10.5, numberOfLines: 1, textOverflow: 'ellipsis' }}>
                  {item().permissions}
                </Text>
              </View>
            </If>
          </View>
        </View>
      }
    >
      <View style={{ paddingHorizontal: 10, paddingTop: 14, paddingBottom: 6 }}>
        <Text style={{ color: C.faint, fontSize: 11, fontWeight: 600, letterSpacing: 0.4 }}>
          {item().header}
        </Text>
      </View>
    </If>
  )
}

export function Results() {
  return (
    <List
      ref={(node) => {
        refs.resultsList = node
      }}
      each={items()}
      keyExtractor={(item) => item.key}
      estimatedItemSize={44}
      style={{ flex: 1 }}
      contentStyle={{ paddingHorizontal: 8, paddingBottom: 12 }}
      empty={<EmptyState />}
    >
      {(item) => ResultCell(item)}
    </List>
  )
}

export function EmptyState() {
  return (
    <View style={{ alignItems: 'center', gap: 6, paddingTop: 48 }}>
      <Text style={{ color: C.dim, fontSize: 14 }}>没有匹配的结果</Text>
      <Text style={{ color: C.faint, fontSize: 12 }}>换个关键词，或从菜单里打开插件市场</Text>
    </View>
  )
}
