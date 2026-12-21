import { Scroll, Text, View } from 'nsh'
import { Input } from 'nsh/base'
import { getMarketPlugin, marketPermissionLabels, planMarketInstall, searchMarket } from '../../plugins/market'
import { iconNameOf, renderIcon } from '../../icons'
import { C, actionsOpen, marketBusy, marketError, marketIndex, marketNotice, marketQuery, marketSelected } from '../state'
import { closeMarket, installMarketPlugin, installedVersionOf, loadMarketIndex, marketTrustSummary } from '../market'
import { ActionsPanel, Toast, ViewHeader, iconView } from '../components'

export const MARKET_ACTION_LABELS: Record<string, string> = {
  install: '安装',
  update: '更新',
  reinstall: '重新安装',
}

export function MarketView() {
  const index = marketIndex()
  const selectedId = marketSelected()
  const entry = selectedId && index ? getMarketPlugin(index, selectedId) : null
  if (entry) {
    const installed = installedVersionOf(entry.id)
    const plan = planMarketInstall(entry, installed)
    const busy = marketBusy() === entry.id
    const permissions = marketPermissionLabels(entry)
    return (
      <View style={{ flex: 1 }}>
        <ViewHeader title={entry.title} meta={entry.author} onBack={() => marketSelected.set(null)} />
        <Scroll style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: 18, paddingVertical: 14, gap: 14 }}>
            <View style={{ gap: 4 }}>
              <Text style={{ color: C.text, fontSize: 18, fontWeight: 600 }}>{entry.title}</Text>
              <Text style={{ color: C.dim, fontSize: 13 }}>
                {`${entry.id} · ${entry.version} (build ${entry.build}) · ${entry.author}`}
              </Text>
            </View>
            <Text style={{ color: C.text, fontSize: 14, lineHeight: 21 }}>{entry.description}</Text>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {entry.categories.map((category) => (
                <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: '#0000000d' }}>
                  <Text style={{ color: C.dim, fontSize: 12 }}>{category}</Text>
                </View>
              ))}
            </View>
            {entry.keywords.length > 0 ? (
              <Text style={{ color: C.dim, fontSize: 12 }}>{`关键词：${entry.keywords.join('、')}`}</Text>
            ) : null}
            <View style={{ gap: 6 }}>
              <Text style={{ color: C.dim, fontSize: 12, fontWeight: 600 }}>所需权限</Text>
              {permissions.length > 0 ? (
                permissions.map((permission) => (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 }}>
                    <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: C.faint }} />
                    <Text style={{ color: C.text, fontSize: 13 }}>{permission}</Text>
                  </View>
                ))
              ) : (
                <Text style={{ color: C.faint, fontSize: 13 }}>未声明特殊权限</Text>
              )}
            </View>
            {installed ? (
              <Text style={{ color: C.dim, fontSize: 12 }}>{`已安装版本：${installed.version} (build ${installed.build})`}</Text>
            ) : (
              <Text style={{ color: C.faint, fontSize: 12 }}>尚未安装</Text>
            )}
            <Text style={{ color: marketTrustSummary(entry).ok ? C.dim : C.err, fontSize: 12 }}>
              {`信任：${marketTrustSummary(entry).text}`}
            </Text>
            {marketNotice() ? <Text style={{ color: C.dim, fontSize: 12 }}>{marketNotice()}</Text> : null}
          </View>
        </Scroll>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.hairline }}>
          <Text style={{ color: C.dim, fontSize: 12, flex: 1 }}>{plan.ok ? '' : plan.error}</Text>
          <View onPress={() => marketSelected.set(null)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: '#ffffffb3' }}>
            <Text style={{ color: C.text, fontSize: 13, fontWeight: 500 }}>返回列表</Text>
          </View>
          {plan.ok ? (
            <View
              onPress={busy ? undefined : () => void installMarketPlugin(entry)}
              style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: busy ? '#a0cfff' : C.accent }}
            >
              <Text style={{ color: '#ffffff', fontSize: 13, fontWeight: 600 }}>
                {busy ? '处理中…' : MARKET_ACTION_LABELS[plan.action]}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    )
  }
  const results = index ? searchMarket(index, marketQuery()) : []
  return (
    <View style={{ flex: 1 }}>
      <ViewHeader title="插件市场" meta={index ? `${index.plugins.length} 个插件` : '静态索引'} onBack={closeMarket} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8 }}>
        {renderIcon('search', 16, C.faint)}
        <Input
          autoFocus
          value={marketQuery()}
          onChange={({ value }) => marketQuery.set(value)}
          placeholder="搜索插件…"
          style={{ flex: 1, color: C.text, fontSize: 15, backgroundColor: 'transparent', placeholderColor: C.faint, caretColor: C.text }}
        />
        <View
          onPress={() => void loadMarketIndex()}
          style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: '#ffffffb3' }}
        >
          <Text style={{ color: C.text, fontSize: 12 }}>刷新</Text>
        </View>
      </View>
      <Scroll style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 8, paddingBottom: 24 }}>
          {marketError() ? (
            <Text style={{ color: C.err, fontSize: 12, paddingHorizontal: 14, paddingVertical: 10 }}>{marketError()}</Text>
          ) : null}
          {index && results.length === 0 && !marketError() ? (
            <Text style={{ color: C.dim, fontSize: 13, paddingHorizontal: 14, paddingVertical: 10 }}>没有匹配的插件</Text>
          ) : null}
          {results.map((item) => {
            const installed = installedVersionOf(item.id)
            const plan = planMarketInstall(item, installed)
            return (
              <View
                onPress={() => {
                  marketNotice.set('')
                  marketSelected.set(item.id)
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10 }}
              >
                {iconView(iconNameOf(item.icon ?? '') ?? 'puzzle')}
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                    <Text style={{ color: C.text, fontSize: 15 }}>{item.title}</Text>
                    <Text style={{ color: C.faint, fontSize: 12 }}>{item.version}</Text>
                    {installed ? <Text style={{ color: C.ok, fontSize: 11 }}>已安装</Text> : null}
                  </View>
                  <Text style={{ color: C.dim, fontSize: 12, numberOfLines: 1, textOverflow: 'ellipsis' }}>
                    {item.description}
                  </Text>
                </View>
                <Text style={{ color: C.dim, fontSize: 12 }}>
                  {plan.ok ? MARKET_ACTION_LABELS[plan.action] : item.author}
                </Text>
              </View>
            )
          })}
        </View>
      </Scroll>
      {actionsOpen() ? <ActionsPanel /> : null}
      <Toast />
    </View>
  )
}
