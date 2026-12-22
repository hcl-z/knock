import { Image, List, Text, View } from 'nsh'
import { Icon } from 'nsh-icon'
import { ICONS } from '../icons'
import { C } from './theme'
import { DevDot, DevLabel } from './components'
import { refs, selected } from './state'
import { items, runRow } from './commands'
import type { ListItem } from './types'

export function ResultCell(item: () => ListItem) {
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
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingHorizontal: 12,
            paddingVertical: 9,
            borderRadius: 10,
            backgroundColor: selected() === item().index ? C.rowActive : 'transparent',
          }}
        >
          <View style={{ width: 28, height: 28 }}>
            <If
              when={item().iconImage !== null}
              else={
                <If
                  when={item().iconName !== null}
                  else={
                    <View style={{ width: 28, height: 28, borderRadius: 7, backgroundColor: C.field, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: C.text, fontSize: 13, fontWeight: 600 }}>{item().glyph}</Text>
                    </View>
                  }
                >
                  <View style={{ width: 28, height: 28, borderRadius: 7, backgroundColor: C.field, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon icon={ICONS[item().iconName ?? 'settings']} size={16} class={`text-[color:${C.text}]`} />
                  </View>
                </If>
              }
            >
              <View style={{ width: 28, height: 28, borderRadius: 7, overflow: 'hidden' }}>
                <Image src={item().iconImage ?? ''} style={{ width: 28, height: 28, objectFit: 'cover' }} />
              </View>
            </If>
            <If when={item().dev}>
              <DevDot />
            </If>
          </View>
          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: C.text, fontSize: 15, flexShrink: 0 }}>{item().title}</Text>
            <If when={item().dev}>
              <DevLabel />
            </If>
            <If when={item().subtitle !== null}>
              <Text style={{ flex: 1, minWidth: 0, color: C.dim, fontSize: 13, numberOfLines: 1, textOverflow: 'ellipsis' }}>
                {item().subtitle}
              </Text>
            </If>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 2 }}>
            <Text style={{ color: C.dim, fontSize: 13, numberOfLines: 1 }}>
              {item().source}
            </Text>
          </View>
        </View>
      }
    >
      <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 5 }}>
        <Text style={{ color: C.dim, fontSize: 12, fontWeight: 600 }}>{item().header}</Text>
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
      estimatedItemSize={46}
      style={{ flex: 1 }}
      contentStyle={{ paddingHorizontal: 8, paddingBottom: 64 }}
      empty={<EmptyState />}
    >
      {(item) => ResultCell(item)}
    </List>
  )
}

export function EmptyState() {
  return (
    <View style={{ padding: 20 }}>
      <Text style={{ color: C.dim, fontSize: 14 }}>没有匹配的结果</Text>
    </View>
  )
}
