import { Image, List, Text, View } from 'nsh'
import { Icon } from 'nsh-icon'
import { ICONS, renderIcon } from '../icons'
import { C } from './theme'
import { DevDot, DevLabel } from './components'
import { appSettings, refs, selected } from './state'
import { items, runRow } from './commands'
import { openMarket } from './market'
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
          onMouseMove={() => {
            const value = item()
            if (value.row && selected() !== value.index) selected.set(value.index)
          }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 15,
            paddingHorizontal: 14,
            height: appSettings().density === 'compact' ? 38 : 46,
            borderRadius: 16,
            backgroundColor: selected() === item().index ? C.card : 'transparent',
            boxShadow: selected() === item().index ? `0 1px 3px ${C.shadow}` : undefined,
          }}
        >
          <View
            style={{
              width: appSettings().density === 'compact' ? 24 : 28,
              height: appSettings().density === 'compact' ? 24 : 28,
              flexShrink: 0,
            }}
          >
            <If
              when={item().iconImage !== null}
              else={
                <If
                  when={item().iconName !== null}
                  else={
                    <View
                      style={{
                        width: appSettings().density === 'compact' ? 24 : 28,
                        height: appSettings().density === 'compact' ? 24 : 28,
                        borderRadius: appSettings().density === 'compact' ? 8 : 9,
                        backgroundColor: C.card,
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: `0 1px 2px ${C.shadow}`,
                      }}
                    >
                      <Text style={{ color: C.text, fontSize: 13, fontWeight: 600 }}>{item().glyph}</Text>
                    </View>
                  }
                >
                  <View
                    style={{
                      width: appSettings().density === 'compact' ? 24 : 28,
                      height: appSettings().density === 'compact' ? 24 : 28,
                      borderRadius: appSettings().density === 'compact' ? 8 : 9,
                      backgroundColor: C.card,
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: `0 1px 2px ${C.shadow}`,
                    }}
                  >
                    <Icon icon={ICONS[item().iconName ?? 'settings']} size={16} class={`text-[color:${C.text}]`} />
                  </View>
                </If>
              }
            >
              <View
                style={{
                  width: appSettings().density === 'compact' ? 24 : 28,
                  height: appSettings().density === 'compact' ? 24 : 28,
                  borderRadius: appSettings().density === 'compact' ? 8 : 9,
                  overflow: 'hidden',
                  backgroundColor: C.card,
                }}
              >
                <Image
                  src={item().iconImage ?? ''}
                  style={{
                    width: appSettings().density === 'compact' ? 24 : 28,
                    height: appSettings().density === 'compact' ? 24 : 28,
                    objectFit: 'cover',
                  }}
                />
              </View>
            </If>
            <If when={item().dev}>
              <DevDot />
            </If>
          </View>
          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: 11 }}>
            <Text
              style={{
                color: C.text,
                fontSize: 16,
                fontWeight: 500,
                letterSpacing: -0.1,
                flexShrink: 0,
                numberOfLines: 1,
                textOverflow: 'ellipsis',
              }}
            >
              {item().title}
            </Text>
            <If when={item().dev}>
              <DevLabel />
            </If>
            <If when={item().subtitle !== null && appSettings().showSubtitle}>
              <Text
                style={{
                  flex: 1,
                  minWidth: 0,
                  color: C.dim,
                  fontSize: 13.5,
                  numberOfLines: 1,
                  textOverflow: 'ellipsis',
                }}
              >
                {item().subtitle}
              </Text>
            </If>
          </View>
          <If when={appSettings().showSource}>
            <Text
              style={{
                color: C.dim,
                fontSize: 13.5,
                flexShrink: 0,
                maxWidth: 150,
                numberOfLines: 1,
                textOverflow: 'ellipsis',
              }}
            >
              {item().source}
            </Text>
          </If>
        </View>
      }
    >
      <View style={{ paddingHorizontal: 12, paddingTop: 13, paddingBottom: 6 }}>
        <Text style={{ color: C.dim, fontSize: 12.5, fontWeight: 600 }}>{item().header}</Text>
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
      contentStyle={{ paddingHorizontal: 8, paddingBottom: 108 }}
      empty={<EmptyState />}
    >
      {(item) => ResultCell(item)}
    </List>
  )
}

export function EmptyState() {
  return (
    <View style={{ alignItems: 'center', gap: 8, paddingTop: 64, paddingHorizontal: 24 }}>
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 16,
          backgroundColor: C.card,
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: `0 1px 4px ${C.shadow}`,
        }}
      >
        {renderIcon('search-x', 22, C.faint, 1.6)}
      </View>
      <Text style={{ color: C.text, fontSize: 15, fontWeight: 500 }}>没有匹配的结果</Text>
      <Text style={{ color: C.dim, fontSize: 13 }}>试试换个关键词，或去插件市场看看</Text>
      <View
        onPress={openMarket}
        hoverStyle={{ opacity: 0.85 }}
        activeStyle={{ scale: 0.97 }}
        role="button"
        accessibilityLabel="去插件市场看看"
        style={{
          marginTop: 6,
          paddingHorizontal: 14,
          paddingVertical: 6,
          borderRadius: 999,
          backgroundColor: C.accent,
        }}
      >
        <Text style={{ color: C.onAccent, fontSize: 13, fontWeight: 500 }}>去插件市场看看</Text>
      </View>
    </View>
  )
}
