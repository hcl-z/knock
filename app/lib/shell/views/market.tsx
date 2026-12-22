import { Scroll, Text, View } from 'nsh'
import { Input } from 'nsh/base'
import { getMarketPlugin, marketPermissionLabels, planMarketInstall, searchMarket, type MarketPlugin } from '../../plugins/market'
import { renderIcon } from '../../icons'
import { actionsOpen, marketBusy, marketError, marketIndex, marketNotice, marketQuery, marketSelected, plugins } from '../state'
import { C } from '../theme'
import { closeMarket, installMarketPlugin, installedVersionOf, loadMarketIndex, marketTrustSummary } from '../market'
import { ActionsPanel, Toast, ViewHeader, pluginIcon } from '../components'

export const MARKET_ACTION_LABELS: Record<string, string> = {
  install: '安装',
  update: '更新',
  reinstall: '重新安装',
}

function SectionLabel(props: { text: string }) {
  return <Text style={{ color: C.faint, fontSize: 11, fontWeight: 600, letterSpacing: 0.4 }}>{props.text}</Text>
}

function selectedEntry() {
  const selectedId = marketSelected()
  const index = marketIndex()
  return selectedId && index ? getMarketPlugin(index, selectedId) : null
}

function selectedInstalled() {
  const entry = selectedEntry()
  return entry ? installedVersionOf(entry.id) : null
}

function selectedPlan() {
  const entry = selectedEntry()
  return entry ? planMarketInstall(entry, installedVersionOf(entry.id)) : null
}

function selectedPlanError(): string {
  const plan = selectedPlan()
  return plan && !plan.ok ? plan.error : ''
}

function selectedActionLabel(): string {
  const plan = selectedPlan()
  return plan?.ok ? MARKET_ACTION_LABELS[plan.action] : ''
}

function selectedTrust() {
  const entry = selectedEntry()
  return entry ? marketTrustSummary(entry) : null
}

function selectedPermissions(): string[] {
  const entry = selectedEntry()
  return entry ? marketPermissionLabels(entry) : []
}

function selectedBusy(): boolean {
  const entry = selectedEntry()
  return entry ? marketBusy() === entry.id : false
}

function marketResults() {
  const index = marketIndex()
  return index ? searchMarket(index, marketQuery()) : []
}

function marketMeta(): string {
  const index = marketIndex()
  return index ? `${index.plugins.length} 个插件` : '静态索引'
}

function rowActionLabel(item: MarketPlugin): string {
  const plan = planMarketInstall(item, installedVersionOf(item.id))
  return plan.ok ? MARKET_ACTION_LABELS[plan.action] : item.author
}

function rowIsAction(item: MarketPlugin): boolean {
  return planMarketInstall(item, installedVersionOf(item.id)).ok
}

export function MarketView() {
  return (
    <If when={selectedEntry() !== null} else={<MarketList />}>
      <MarketDetail />
    </If>
  )
}

function MarketDetail() {
  return (
    <View style={{ flex: 1 }}>
      <ViewHeader
        title={selectedEntry()?.title ?? ''}
        meta={selectedEntry()?.author ?? ''}
        onBack={() => marketSelected.set(null)}
      />
      <Scroll style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 18, paddingVertical: 16, gap: 18 }}>
          <View style={{ gap: 6 }}>
            <Text style={{ color: C.text, fontSize: 20, fontWeight: 600 }}>{selectedEntry()?.title ?? ''}</Text>
            <Text style={{ color: C.dim, fontSize: 12 }}>
              {`${selectedEntry()?.author ?? ''} · 版本 ${selectedEntry()?.version ?? ''} (build ${selectedEntry()?.build ?? ''})`}
            </Text>
            <Text style={{ color: C.faint, fontSize: 11 }}>{selectedEntry()?.id ?? ''}</Text>
          </View>
          <Text style={{ color: C.text, fontSize: 14, lineHeight: 21 }}>{selectedEntry()?.description ?? ''}</Text>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            <Each of={selectedEntry()?.categories ?? []} key={(category) => category}>
              {(category) => (
                <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: C.chip }}>
                  <Text style={{ color: C.dim, fontSize: 12 }}>{category()}</Text>
                </View>
              )}
            </Each>
          </View>
          <If when={(selectedEntry()?.keywords.length ?? 0) > 0}>
            <View style={{ gap: 6 }}>
              <SectionLabel text="关键词" />
              <Text style={{ color: C.dim, fontSize: 13, lineHeight: 20 }}>
                {(selectedEntry()?.keywords ?? []).join(' · ')}
              </Text>
            </View>
          </If>
          <View style={{ gap: 8 }}>
            <SectionLabel text="所需权限" />
            <If
              when={selectedPermissions().length > 0}
              else={<Text style={{ color: C.faint, fontSize: 13 }}>未声明特殊权限</Text>}
            >
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                <Each of={selectedPermissions()} key={(permission) => permission}>
                  {(permission) => (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        borderRadius: 7,
                        backgroundColor: C.chip,
                      }}
                    >
                      {renderIcon('shield', 11, C.faint)}
                      <Text style={{ color: C.text, fontSize: 12.5 }}>{permission()}</Text>
                    </View>
                  )}
                </Each>
              </View>
            </If>
          </View>
          <View style={{ gap: 8 }}>
            <SectionLabel text="安装状态" />
            <View style={{ gap: 4 }}>
              <If
                when={selectedInstalled() !== null}
                else={<Text style={{ color: C.faint, fontSize: 13 }}>尚未安装</Text>}
              >
                <Text style={{ color: C.text, fontSize: 13 }}>
                  {`已安装版本 ${selectedInstalled()?.version ?? ''} (build ${selectedInstalled()?.build ?? ''})`}
                </Text>
              </If>
              <Text style={{ color: selectedTrust()?.ok ? C.dim : C.err, fontSize: 13 }}>
                {`信任：${selectedTrust()?.text ?? ''}`}
              </Text>
            </View>
          </View>
          <If when={marketNotice() !== ''}>
            <View style={{ padding: 10, borderRadius: 8, backgroundColor: C.chip }}>
              <Text style={{ color: C.dim, fontSize: 12 }}>{marketNotice()}</Text>
            </View>
          </If>
        </View>
      </Scroll>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.hairline }}>
        <Text style={{ color: C.err, fontSize: 12, flex: 1 }}>{selectedPlanError()}</Text>
        <View
          onPress={() => marketSelected.set(null)}
          hoverStyle={{ opacity: 0.75 }}
          accessibilityLabel="返回列表"
          role="button"
          style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: C.card }}
        >
          <Text style={{ color: C.text, fontSize: 13, fontWeight: 500 }}>返回列表</Text>
        </View>
        <If when={selectedPlan()?.ok === true}>
          <View
            onPress={() => {
              if (selectedBusy()) return
              const entry = selectedEntry()
              if (entry) void installMarketPlugin(entry)
            }}
            hoverStyle={{ opacity: 0.85 }}
            activeStyle={{ scale: 0.97 }}
            accessibilityLabel={selectedActionLabel()}
            role="button"
            accessibilityState={{ busy: selectedBusy() }}
            style={{
              paddingHorizontal: 16,
              paddingVertical: 8,
              borderRadius: 10,
              backgroundColor: selectedBusy() ? C.accentBusy : C.accent,
            }}
          >
            <Text style={{ color: C.onAccent, fontSize: 13, fontWeight: 600 }}>
              {selectedBusy() ? '处理中…' : selectedActionLabel()}
            </Text>
          </View>
        </If>
      </View>
    </View>
  )
}

function MarketList() {
  return (
    <View style={{ flex: 1 }}>
      <ViewHeader title="插件市场" meta={marketMeta()} onBack={closeMarket} />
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
          style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: C.card }}
        >
          <Text style={{ color: C.text, fontSize: 12 }}>刷新</Text>
        </View>
      </View>
      <Scroll style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 8, paddingBottom: 24 }}>
          <If when={marketError() !== ''}>
            <Text style={{ color: C.err, fontSize: 12, paddingHorizontal: 14, paddingVertical: 10 }}>{marketError()}</Text>
          </If>
          <If when={marketIndex() !== null && marketResults().length === 0 && marketError() === ''}>
            <Text style={{ color: C.dim, fontSize: 13, paddingHorizontal: 14, paddingVertical: 10 }}>没有匹配的插件</Text>
          </If>
          <Each of={marketResults()} key={(item) => item.id}>
            {(item) => (
              <View
                onPress={() => {
                  marketNotice.set('')
                  marketSelected.set(item().id)
                }}
                hoverStyle={{ backgroundColor: C.hover }}
                accessibilityLabel={item().title}
                role="button"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10 }}
              >
                {pluginIcon(
                  plugins().find((plugin) => plugin.package.manifest.id === item().id) ?? null,
                  item().icon,
                )}
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={{ color: C.text, fontSize: 15, flexShrink: 0 }}>{item().title}</Text>
                    <Text style={{ color: C.faint, fontSize: 12 }}>{item().version}</Text>
                    <If when={installedVersionOf(item().id) !== null}>
                      <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5, backgroundColor: C.okSoft }}>
                        <Text style={{ color: C.ok, fontSize: 10.5, fontWeight: 600 }}>已安装</Text>
                      </View>
                    </If>
                  </View>
                  <Text style={{ color: C.dim, fontSize: 12, numberOfLines: 1, textOverflow: 'ellipsis' }}>
                    {item().description}
                  </Text>
                </View>
                <If when={rowIsAction(item())} else={<Text style={{ color: C.faint, fontSize: 12 }}>{rowActionLabel(item())}</Text>}>
                  <View
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 8,
                      backgroundColor: installedVersionOf(item().id) !== null ? C.card : C.accent,
                    }}
                  >
                    <Text
                      style={{
                        color: installedVersionOf(item().id) !== null ? C.text : C.onAccent,
                        fontSize: 12,
                        fontWeight: 500,
                      }}
                    >
                      {rowActionLabel(item())}
                    </Text>
                  </View>
                </If>
              </View>
            )}
          </Each>
        </View>
      </Scroll>
      {actionsOpen() ? <ActionsPanel /> : null}
      <Toast />
    </View>
  )
}
