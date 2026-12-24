import { Image, Scroll, Text, View, keymap, signal } from 'nsh'
import { marketPermissionLabels, planMarketInstall, type MarketPlugin } from '../../plugins/market'
import { renderIcon } from '../../icons'
import {
  actionsOpen,
  confirmation,
  marketBusy,
  marketCategory,
  marketError,
  marketIndex,
  marketListSelected,
  marketLoading,
  marketNotice,
  marketQuery,
  marketSelected,
  marketTab,
  plugins,
} from '../state'
import { C } from '../theme'
import {
  closeMarket,
  installMarketPlugin,
  installedVersionOf,
  marketCategories,
  marketInstalledCount,
  marketListCurrent,
  marketPlugins,
  marketTrustSummary,
  moveMarketSelection,
  selectedMarketEntry,
  selectedMarketPlan,
} from '../market'
import {
  changelogOf,
  categoryLabelsOf,
  fmtNum,
  highlightsOf,
  pluginStats,
  sizeText,
  taglineOf,
} from '../catalog'
import { BackButton, MarketIconTile, PageHeader, PluginIconTile, SearchField, Segmented, gradientFor } from '../components'
import { resolvePluginIcon } from '../plugin-icons'
import { uninstall } from '../install'

function installedPluginOf(id: string) {
  return plugins().find((plugin) => plugin.package.manifest.id === id) ?? null
}

function planOf(entry: MarketPlugin) {
  return planMarketInstall(entry, installedVersionOf(entry.id))
}

function isInstalled(entry: MarketPlugin): boolean {
  return installedVersionOf(entry.id) !== null
}

function actionLabelOf(entry: MarketPlugin): string {
  if (marketBusy() === entry.id) return '安装中…'
  if (isInstalled(entry)) return '已安装'
  const plan = planOf(entry)
  if (plan.ok && plan.action === 'update') return '更新'
  return '获取'
}

function canInstall(entry: MarketPlugin): boolean {
  return !isInstalled(entry) && planOf(entry).ok && marketBusy() !== entry.id
}

function planError(entry: MarketPlugin): string {
  const plan = planOf(entry)
  return plan.ok ? '' : plan.error
}

function installEntry(entry: MarketPlugin) {
  if (!canInstall(entry)) return
  void installMarketPlugin(entry)
}

function requestUninstall(entry: MarketPlugin) {
  confirmation.set({
    title: '卸载插件',
    message: `确定卸载「${entry.title}」？它的命令、设置和偏好都会移除。`,
    confirmLabel: '卸载',
    onConfirm: () => {
      const plugin = installedPluginOf(entry.id)
      if (plugin) void uninstall({ plugin })
    },
  })
}

function openEntry(entry: MarketPlugin) {
  marketNotice.set('')
  marketSelected.set(entry.id)
}

function InstallPill(props: { entry: MarketPlugin; big?: boolean }) {
  return (
    <View
      role="button"
      accessibilityLabel={actionLabelOf(props.entry)}
      accessibilityState={{ busy: marketBusy() === props.entry.id }}
      onPress={() => installEntry(props.entry)}
      hoverStyle={isInstalled(props.entry) ? undefined : { opacity: 0.82 }}
      activeStyle={isInstalled(props.entry) ? undefined : { scale: 0.96 }}
      style={{
        height: props.big ? 36 : 28,
        paddingHorizontal: props.big ? 18 : 12,
        borderRadius: 999,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        flexShrink: 0,
        backgroundColor: isInstalled(props.entry) ? C.chip : C.text,
      }}
    >
      <If when={isInstalled(props.entry)}>
        <View style={{ marginRight: -1 }}>{renderIcon('check', 12, C.dim, 2.4)}</View>
      </If>
      <Text
        style={{
          color: isInstalled(props.entry) ? C.dim : C.onInvert,
          fontSize: props.big ? 14 : 12.5,
          fontWeight: 500,
        }}
      >
        {actionLabelOf(props.entry)}
      </Text>
    </View>
  )
}

function DetailActions(props: { entry: MarketPlugin }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }}>
      <If
        when={isInstalled(props.entry)}
        else={<InstallPill entry={props.entry} big />}
      >
        <View
          style={{
            height: 36,
            paddingHorizontal: 16,
            borderRadius: 999,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            backgroundColor: C.chip,
          }}
        >
          {renderIcon('check', 13, C.dim, 2.4)}
          <Text style={{ color: C.dim, fontSize: 14, fontWeight: 500 }}>已安装</Text>
        </View>
        <View
          role="button"
          accessibilityLabel="卸载"
          onPress={() => requestUninstall(props.entry)}
          hoverStyle={{ opacity: 0.82 }}
          activeStyle={{ scale: 0.96 }}
          style={{
            height: 36,
            paddingHorizontal: 16,
            borderRadius: 999,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: C.errSoft,
          }}
        >
          <Text style={{ color: C.err, fontSize: 14, fontWeight: 500 }}>卸载</Text>
        </View>
      </If>
    </View>
  )
}

function HeroIcon(props: { entry: MarketPlugin }) {
  const spec = resolvePluginIcon(null, props.entry.icon ?? null)
  return (
    <View
      style={{
        width: 88,
        height: 88,
        borderRadius: 26,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#ffffff33',
        borderWidth: 1,
        borderColor: '#ffffff55',
        flexShrink: 0,
        overflow: 'hidden',
      }}
    >
      <If
        when={spec.kind === 'image'}
        else={
          <If
            when={spec.kind === 'icon'}
            else={
              <Text style={{ color: '#ffffff', fontSize: 42, fontWeight: 600 }}>
                {spec.kind === 'glyph' ? spec.text : '?'}
              </Text>
            }
          >
            {renderIcon(spec.kind === 'icon' ? spec.name : 'puzzle', 42, '#ffffff', 1.7)}
          </If>
        }
      >
        <Image src={spec.kind === 'image' ? spec.src : ''} style={{ width: 88, height: 88, objectFit: 'cover' }} />
      </If>
    </View>
  )
}

function Hero(props: { entry: MarketPlugin }) {
  const stats = () => pluginStats(props.entry)
  return (
    <View
      role="button"
      accessibilityLabel={props.entry.title}
      onPress={() => openEntry(props.entry)}
      hoverStyle={{ opacity: 0.95 }}
      style={{
        marginBottom: 18,
        borderRadius: 24,
        padding: 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 20,
        overflow: 'hidden',
        backgroundImage: gradientFor(props.entry.id),
        boxShadow: `0 12px 30px ${C.shadow}`,
      }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
          {renderIcon('sparkles', 14, '#ffffffe6', 1.9)}
          <Text style={{ color: '#ffffffe6', fontSize: 12, fontWeight: 600, letterSpacing: 0.5 }}>本周精选</Text>
        </View>
        <Text style={{ color: '#ffffff', fontSize: 24, fontWeight: 700, numberOfLines: 1, textOverflow: 'ellipsis' }}>
          {props.entry.title}
        </Text>
        <Text
          style={{
            marginTop: 4,
            color: '#ffffffd9',
            fontSize: 14,
            lineHeight: 19,
            numberOfLines: 2,
            textOverflow: 'ellipsis',
          }}
        >
          {taglineOf(props.entry)}
        </Text>
        <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ color: '#ffffffe6', fontSize: 12.5 }}>{`★ ${stats().rating.toFixed(1)}`}</Text>
          <Text style={{ color: '#ffffffcc', fontSize: 12.5 }}>{`${fmtNum(stats().downloads)} 次下载`}</Text>
          <Text style={{ color: '#ffffffcc', fontSize: 12.5 }}>{props.entry.author}</Text>
        </View>
      </View>
      <HeroIcon entry={props.entry} />
    </View>
  )
}

function MarketCard(props: { entry: MarketPlugin; index: number }) {
  const stats = () => pluginStats(props.entry)
  const category = () => categoryLabelsOf(props.entry)[0] ?? '未分类'
  const selected = () => marketListSelected() === props.index
  return (
    <View
      role="button"
      accessibilityLabel={props.entry.title}
      onPress={() => openEntry(props.entry)}
      onMouseMove={() => {
        if (marketListSelected() !== props.index) marketListSelected.set(props.index)
      }}
      style={{
        width: '49%',
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 14,
        padding: 14,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: C.hairline,
        backgroundColor: C.card,
        outlineWidth: selected() ? 2 : 0,
        outlineColor: `${C.accent}4d`,
        outlineStyle: 'solid',
        boxShadow: selected() ? `0 4px 14px ${C.shadow}` : `0 1px 2px ${C.shadow}`,
      }}
    >
      <MarketIconTile entry={props.entry} size={48} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text
            style={{
              flex: 1,
              minWidth: 0,
              color: C.text,
              fontSize: 15,
              fontWeight: 600,
              numberOfLines: 1,
              textOverflow: 'ellipsis',
            }}
          >
            {props.entry.title}
          </Text>
          <InstallPill entry={props.entry} />
        </View>
        <Text
          style={{
            marginTop: 2,
            color: C.dim,
            fontSize: 12.5,
            lineHeight: 18,
            numberOfLines: 2,
            textOverflow: 'ellipsis',
            minHeight: 36,
          }}
        >
          {props.entry.description}
        </Text>
        <View style={{ marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={{ color: '#f59e0b', fontSize: 12 }}>★</Text>
          <Text style={{ color: C.text, fontSize: 12.5, fontWeight: 500 }}>{stats().rating.toFixed(1)}</Text>
          <Text style={{ marginLeft: 4, color: C.faint, fontSize: 12 }}>{`${fmtNum(stats().downloads)} 下载`}</Text>
          <Text style={{ color: C.faint, fontSize: 12 }}>{`· ${category()}`}</Text>
        </View>
      </View>
    </View>
  )
}

const SKELETON_CARDS = [0, 1, 2, 3, 4, 5]
const SKELETON_CATEGORIES = [56, 72, 64, 56]

function SkeletonBar(props: { width: number | `${number}%`; height: number; radius?: number; marginTop?: number }) {
  return (
    <View
      style={{
        width: props.width,
        height: props.height,
        borderRadius: props.radius ?? 6,
        marginTop: props.marginTop,
        backgroundColor: C.chip,
        animationName: 'pulse',
        animationDuration: 1400,
      }}
    />
  )
}

function MarketCardSkeleton() {
  return (
    <View
      style={{
        width: '49%',
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 14,
        padding: 14,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: C.hairline,
        backgroundColor: C.card,
      }}
    >
      <SkeletonBar width={48} height={48} radius={13} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <SkeletonBar width="58%" height={16} radius={6} />
          <SkeletonBar width={52} height={26} radius={999} />
        </View>
        <SkeletonBar width="92%" height={12} radius={5} marginTop={8} />
        <SkeletonBar width="66%" height={12} radius={5} marginTop={6} />
        <SkeletonBar width="48%" height={11} radius={5} marginTop={12} />
      </View>
    </View>
  )
}

function MarketSkeleton() {
  return (
    <View testID="market-skeleton">
      <View
        style={{
          marginBottom: 18,
          borderRadius: 24,
          padding: 20,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 20,
          borderWidth: 1,
          borderColor: C.hairline,
          backgroundColor: C.card,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <SkeletonBar width={72} height={12} radius={5} />
          <SkeletonBar width="46%" height={24} radius={8} marginTop={10} />
          <SkeletonBar width="84%" height={14} radius={6} marginTop={10} />
          <SkeletonBar width="58%" height={14} radius={6} marginTop={6} />
          <View style={{ marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <SkeletonBar width={42} height={12} radius={5} />
            <SkeletonBar width={68} height={12} radius={5} />
            <SkeletonBar width={54} height={12} radius={5} />
          </View>
        </View>
        <SkeletonBar width={88} height={88} radius={26} />
      </View>
      <View style={{ marginBottom: 10, paddingHorizontal: 2 }}>
        <SkeletonBar width={76} height={13} radius={5} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Each of={SKELETON_CARDS} key={(item) => String(item)}>
          {() => <MarketCardSkeleton />}
        </Each>
      </View>
    </View>
  )
}

function MarketList() {
  const showSkeleton = () => marketLoading() && marketIndex() === null
  const showHero = () =>
    !showSkeleton() &&
    marketTab() === 'discover' &&
    marketQuery().trim() === '' &&
    marketCategory() === '全部' &&
    marketPlugins().length > 0
  const featured = () => marketPlugins()[0] ?? null
  const listTitle = () => {
    if (marketQuery().trim()) return `搜索结果（${marketPlugins().length}）`
    if (marketTab() === 'installed') return '已安装的插件'
    return '全部插件'
  }
  return (
    <View style={{ flex: 1 }}>
      <View style={{ height: 72, flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20 }}>
        <BackButton onPress={closeMarket} />
        <SearchField
          grow
          value={() => marketQuery()}
          onChange={(value) => {
            marketQuery.set(value)
            marketListSelected.set(0)
          }}
          placeholder="搜索插件、命令、作者…"
        />
      </View>
      <View
        style={{
          flexShrink: 0,
          flexDirection: 'row',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 6,
          paddingHorizontal: 20,
          paddingBottom: 12,
        }}
      >
        <If
          when={!showSkeleton()}
          else={
            <Each of={SKELETON_CATEGORIES} key={(width, index) => `${index}:${width}`}>
              {(width) => <SkeletonBar width={width()} height={26} radius={999} />}
            </Each>
          }
        >
          <Each of={marketCategories()} key={(category) => category}>
            {(category) => (
              <View
                role="button"
                accessibilityLabel={category()}
                onPress={() => {
                  marketCategory.set(category())
                  marketListSelected.set(0)
                }}
                hoverStyle={{ backgroundColor: C.hover }}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 5,
                  borderRadius: 999,
                  flexShrink: 0,
                  backgroundColor: marketCategory() === category() ? C.text : 'transparent',
                }}
              >
                <Text
                  style={{
                    color: marketCategory() === category() ? C.onInvert : C.dim,
                    fontSize: 13,
                    fontWeight: 500,
                  }}
                >
                  {category()}
                </Text>
              </View>
            )}
          </Each>
          <View style={{ width: 1, height: 16, backgroundColor: C.hairline, marginHorizontal: 4, flexShrink: 0 }} />
          <View
            role="button"
            accessibilityLabel="已安装"
            accessibilityState={{ selected: marketTab() === 'installed' }}
            onPress={() => {
              marketTab.set(marketTab() === 'installed' ? 'discover' : 'installed')
              marketListSelected.set(0)
            }}
            hoverStyle={marketTab() === 'installed' ? undefined : { backgroundColor: C.hover }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 12,
              paddingVertical: 5,
              borderRadius: 999,
              flexShrink: 0,
              backgroundColor: marketTab() === 'installed' ? C.accent : 'transparent',
            }}
          >
            {renderIcon('check', 14, marketTab() === 'installed' ? C.onAccent : C.dim, 2.4)}
            <Text style={{ color: marketTab() === 'installed' ? C.onAccent : C.dim, fontSize: 13, fontWeight: 500 }}>
              {`已安装 ${marketInstalledCount()}`}
            </Text>
          </View>
        </If>
      </View>
      <Scroll style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 20, paddingBottom: 112 }}>
          <If when={marketError() !== ''}>
            <View
              style={{
                marginBottom: 12,
                paddingHorizontal: 12,
                paddingVertical: 9,
                borderRadius: 12,
                backgroundColor: C.errSoft,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              {renderIcon('alert-circle', 15, C.err, 1.9)}
              <Text style={{ flex: 1, color: C.err, fontSize: 12.5 }}>{marketError()}</Text>
            </View>
          </If>
          <If
            when={!showSkeleton()}
            else={<MarketSkeleton />}
          >
            <If when={showHero() && featured() !== null}>
              <If when={featured() !== null}>
                <Hero entry={featured() as MarketPlugin} />
              </If>
            </If>
            <View style={{ marginBottom: 8, paddingHorizontal: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ color: C.dim, fontSize: 12.5, fontWeight: 600 }}>{listTitle()}</Text>
            </View>
            <If
              when={marketPlugins().length > 0}
              else={
                <View style={{ alignItems: 'center', gap: 7, paddingTop: 54, paddingBottom: 20 }}>
                  {renderIcon('search-x', 34, C.faint, 1.5)}
                  <Text style={{ color: C.text, fontSize: 15, fontWeight: 500 }}>
                    {marketTab() === 'installed' && !marketQuery().trim() ? '这里还没有插件' : '没有找到匹配的插件'}
                  </Text>
                  <Text style={{ color: C.dim, fontSize: 13 }}>
                    {marketTab() === 'installed' && !marketQuery().trim() ? '去「发现」里挑几个吧' : '换个关键词试试'}
                  </Text>
                </View>
              }
            >
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                <Each of={marketPlugins()} key={(entry) => entry.id}>
                  {(entry, index) => <MarketCard entry={entry()} index={index()} />}
                </Each>
              </View>
            </If>
          </If>
        </View>
      </Scroll>
    </View>
  )
}

function Stat(props: { label: string; value?: string; sub?: string; children?: any }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 1, paddingHorizontal: 8, paddingVertical: 12 }}>
      <Text style={{ color: C.faint, fontSize: 11, fontWeight: 500 }}>{props.label}</Text>
      <If
        when={props.children !== undefined}
        else={<Text style={{ color: C.text, fontSize: 16, fontWeight: 600 }}>{props.value ?? ''}</Text>}
      >
        <View style={{ height: 22, flexDirection: 'row', alignItems: 'center' }}>{props.children}</View>
      </If>
      <If when={Boolean(props.sub)}>
        <Text style={{ color: C.faint, fontSize: 11 }}>{props.sub ?? ''}</Text>
      </If>
    </View>
  )
}

function Divider() {
  return <View style={{ width: 1, backgroundColor: C.hairline, marginVertical: 10 }} />
}

function InfoLine(props: { label: string; value: string; tone?: 'ok' | 'err' }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Text style={{ color: C.faint, fontSize: 12.5, flexShrink: 0 }}>{props.label}</Text>
      <Text
        style={{
          flexShrink: 1,
          minWidth: 0,
          color: props.tone === 'ok' ? C.ok : props.tone === 'err' ? C.err : C.text,
          fontSize: 12.5,
          textAlign: 'right',
          numberOfLines: 2,
          textOverflow: 'ellipsis',
        }}
      >
        {props.value}
      </Text>
    </View>
  )
}

function Preview(props: { entry: MarketPlugin }) {
  const manifest = () => installedPluginOf(props.entry.id)?.package.manifest ?? null
  const commands = () => {
    const list = manifest()?.commands ?? []
    if (list.length > 0) {
      return list.slice(0, 4).map((command) => ({ title: command.title, icon: command.icon ?? props.entry.icon ?? null }))
    }
    return [{ title: props.entry.title, icon: props.entry.icon ?? null }]
  }
  const count = () => manifest()?.commands.length ?? Math.max(2, Math.min(6, props.entry.keywords.length + 1))
  const tags = () => props.entry.keywords.slice(0, 3)
  return (
    <View style={{ flexDirection: 'row', gap: 12, marginBottom: 20, height: 210 }}>
      <View
        style={{
          width: 330,
          height: 210,
          flexShrink: 0,
          borderRadius: 16,
          padding: 16,
          overflow: 'hidden',
          backgroundImage: gradientFor(props.entry.id),
        }}
      >
        <View
          style={{
            borderRadius: 12,
            backgroundColor: '#f7f7fa',
            padding: 10,
            boxShadow: '0 10px 24px #00000026',
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 6,
              paddingBottom: 7,
              borderBottomWidth: 1,
              borderBottomColor: '#00000014',
            }}
          >
            {renderIcon('search', 12, '#5f5f66', 1.8)}
            <Text style={{ color: '#5f5f66', fontSize: 11.5 }}>{commands()[0]?.title ?? props.entry.title}</Text>
            <View style={{ width: 1.5, height: 13, backgroundColor: '#1c1c1e' }} />
          </View>
          <View style={{ marginTop: 5, gap: 2 }}>
            <Each of={commands()} key={(command, index) => `${index}:${command.title}`}>
              {(command, index) => (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 7,
                    paddingHorizontal: 6,
                    height: 26,
                    borderRadius: 7,
                    backgroundColor: index() === 0 ? '#0000000d' : 'transparent',
                  }}
                >
                  <PluginIconTile
                    plugin={installedPluginOf(props.entry.id)}
                    icon={command().icon}
                    size={18}
                  />
                  <Text style={{ color: '#1c1c1e', fontSize: 11.5, fontWeight: 500, flexShrink: 1, numberOfLines: 1 }}>
                    {command().title}
                  </Text>
                  <Text style={{ marginLeft: 'auto', color: '#5f5f66', fontSize: 10.5, numberOfLines: 1 }}>
                    {props.entry.title}
                  </Text>
                </View>
              )}
            </Each>
          </View>
        </View>
      </View>

      <View
        style={{
          width: 330,
          height: 210,
          flexShrink: 0,
          borderRadius: 16,
          padding: 20,
          justifyContent: 'space-between',
          backgroundColor: '#1c1c1e',
        }}
      >
        <MarketIconTile entry={props.entry} size={44} />
        <View>
          <Text
            style={{
              color: '#ffffff',
              fontSize: 20,
              lineHeight: 24,
              fontWeight: 700,
              numberOfLines: 2,
              textOverflow: 'ellipsis',
            }}
          >
            {taglineOf(props.entry)}
          </Text>
          <Text
            style={{
              marginTop: 8,
              color: '#ffffff99',
              fontSize: 12.5,
              lineHeight: 17,
              numberOfLines: 2,
              textOverflow: 'ellipsis',
            }}
          >
            {highlightsOf(props.entry)[0]}
          </Text>
        </View>
      </View>

      <View
        style={{
          width: 200,
          height: 210,
          flexShrink: 0,
          borderRadius: 16,
          padding: 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: C.card,
          boxShadow: `0 1px 2px ${C.shadow}`,
        }}
      >
        <Text style={{ color: C.text, fontSize: 52, lineHeight: 54, fontWeight: 700 }}>{`${count()}`}</Text>
        <Text style={{ marginTop: 8, color: C.dim, fontSize: 13 }}>条可用命令</Text>
        <View style={{ marginTop: 16, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4 }}>
          <Each of={tags()} key={(tag) => tag}>
            {(tag) => (
              <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: C.chip }}>
                <Text style={{ color: C.dim, fontSize: 11 }}>{tag()}</Text>
              </View>
            )}
          </Each>
        </View>
      </View>
    </View>
  )
}

function MarketDetail() {
  const entry = () => selectedMarketEntry()
  const tab = signal<'about' | 'commands' | 'changelog'>('about')
  const stats = () => {
    const current = entry()
    return current ? pluginStats(current) : null
  }
  const trust = () => {
    const current = entry()
    return current ? marketTrustSummary(current) : { text: '', ok: true }
  }
  const permissions = () => {
    const current = entry()
    return current ? marketPermissionLabels(current) : []
  }
  const manifest = () => {
    const current = entry()
    return current ? (installedPluginOf(current.id)?.package.manifest ?? null) : null
  }
  const currentPlanError = () => {
    const current = entry()
    return current ? planError(current) : ''
  }
  return (
    <View style={{ flex: 1 }}>
      <PageHeader title={entry()?.title ?? ''} crumb="插件市场" onBack={() => marketSelected.set(null)} />
      <Scroll style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 20, paddingBottom: 112 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18, paddingTop: 2, paddingBottom: 18 }}>
            <If when={entry() !== null}>
              <MarketIconTile entry={entry() as MarketPlugin} size={84} />
            </If>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: C.text, fontSize: 26, lineHeight: 31, fontWeight: 700, letterSpacing: -0.3 }}>
                {entry()?.title ?? ''}
              </Text>
              <Text
                style={{
                  marginTop: 2,
                  color: C.dim,
                  fontSize: 14.5,
                  numberOfLines: 1,
                  textOverflow: 'ellipsis',
                }}
              >
                {entry() ? taglineOf(entry() as MarketPlugin) : ''}
              </Text>
              <View style={{ marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ color: C.faint, fontSize: 12.5 }}>开发者：</Text>
                <Text style={{ color: C.accent, fontSize: 12.5 }}>{entry()?.author ?? ''}</Text>
                <If when={stats()?.builtin === true}>
                  <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5, backgroundColor: C.chip }}>
                    <Text style={{ color: C.dim, fontSize: 11 }}>预装</Text>
                  </View>
                </If>
              </View>
            </View>
            <If when={entry() !== null}>
              <DetailActions entry={entry() as MarketPlugin} />
            </If>
          </View>

          <View
            style={{
              marginBottom: 24,
              flexDirection: 'row',
              alignItems: 'stretch',
              backgroundColor: C.card,
              borderRadius: 16,
              overflow: 'hidden',
              boxShadow: `0 1px 2px ${C.shadow}`,
            }}
          >
            <Stat
              label="评分"
              sub={`${fmtNum(stats()?.ratingCount ?? 0)} 条评价`}
            >
              <Text style={{ color: '#f59e0b', fontSize: 15 }}>★</Text>
              <Text style={{ marginLeft: 3, color: C.text, fontSize: 16, fontWeight: 600 }}>
                {stats()?.rating.toFixed(1) ?? ''}
              </Text>
            </Stat>
            <Divider />
            <Stat label="下载量" value={fmtNum(stats()?.downloads ?? 0)} sub="次" />
            <Divider />
            <Stat label="版本" value={entry()?.version ?? ''} sub={stats()?.updated ?? ''} />
            <Divider />
            <Stat label="大小" value={entry() ? sizeText(entry() as MarketPlugin) : '—'} sub="安装后" />
            <Divider />
            <Stat
              label="分类"
              value={entry() ? (categoryLabelsOf(entry() as MarketPlugin)[0] ?? '未分类') : '—'}
              sub={stats()?.license ?? ''}
            />
          </View>

          <If when={currentPlanError() !== ''}>
            <Text style={{ marginBottom: 12, color: C.err, fontSize: 12.5 }}>{currentPlanError()}</Text>
          </If>
          <If when={marketNotice() !== ''}>
            <View style={{ marginBottom: 14, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, backgroundColor: C.chip }}>
              <Text style={{ color: C.dim, fontSize: 12.5 }}>{marketNotice()}</Text>
            </View>
          </If>

          <If when={entry() !== null}>
            <Preview entry={entry() as MarketPlugin} />
          </If>

          <View style={{ marginBottom: 16, alignItems: 'flex-start' }}>
            <Segmented
              value={() => tab()}
              options={[
                { value: 'about', label: '简介' },
                { value: 'commands', label: `命令 (${manifest()?.commands.length ?? 0})` },
                { value: 'changelog', label: '更新日志' },
              ]}
              onChange={(value) => tab.set(value)}
            />
          </View>

          <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <If when={tab() === 'about'}>
                <View>
                  <Text style={{ color: C.text, fontSize: 14.5, lineHeight: 22 }}>{entry()?.description ?? ''}</Text>
                  <Text style={{ marginTop: 20, marginBottom: 8, color: C.text, fontSize: 14, fontWeight: 600 }}>
                    功能亮点
                  </Text>
                  <View style={{ gap: 8 }}>
                    <Each of={entry() ? highlightsOf(entry() as MarketPlugin) : []} key={(item) => item}>
                      {(item) => (
                        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                          <View style={{ width: 6, height: 6, borderRadius: 3, marginTop: 7, backgroundColor: C.accent, flexShrink: 0 }} />
                          <Text style={{ flex: 1, color: C.text, fontSize: 14, lineHeight: 20 }}>{item()}</Text>
                        </View>
                      )}
                    </Each>
                  </View>
                </View>
              </If>
              <If when={tab() === 'commands'}>
                <If
                  when={manifest() !== null}
                  else={
                    <View
                      style={{
                        paddingHorizontal: 16,
                        paddingVertical: 24,
                        borderRadius: 16,
                        backgroundColor: C.card,
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ color: C.dim, fontSize: 13 }}>安装后可在这里查看插件提供的命令</Text>
                    </View>
                  }
                >
                  <View style={{ backgroundColor: C.card, borderRadius: 16, overflow: 'hidden', boxShadow: `0 1px 2px ${C.shadow}` }}>
                    <Each of={manifest()?.commands ?? []} key={(command) => command.name}>
                      {(command, index) => (
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 12,
                            paddingHorizontal: 14,
                            paddingVertical: 10,
                            borderTopWidth: index() === 0 ? 0 : 1,
                            borderTopColor: C.hairline,
                          }}
                        >
                          <PluginIconTile
                            plugin={installedPluginOf(entry()?.id ?? '')}
                            icon={command().icon ?? null}
                            size={30}
                          />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={{ color: C.text, fontSize: 14, fontWeight: 500 }}>{command().title}</Text>
                            <If when={Boolean(command().subtitle ?? command().description)}>
                              <Text style={{ color: C.dim, fontSize: 12.5, numberOfLines: 1, textOverflow: 'ellipsis' }}>
                                {command().subtitle ?? command().description ?? ''}
                              </Text>
                            </If>
                          </View>
                          <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: C.chip }}>
                            <Text style={{ color: C.faint, fontSize: 11 }}>命令</Text>
                          </View>
                        </View>
                      )}
                    </Each>
                  </View>
                </If>
              </If>
              <If when={tab() === 'changelog'}>
                <View style={{ gap: 16 }}>
                  <Each of={entry() ? changelogOf(entry() as MarketPlugin) : []} key={(item) => item.version}>
                    {(item, index) => (
                      <View style={{ paddingLeft: 16, borderLeftWidth: 2, borderLeftColor: C.hairline }}>
                        <View
                          style={{
                            position: 'absolute',
                            left: -5,
                            top: 5,
                            width: 8,
                            height: 8,
                            borderRadius: 4,
                            backgroundColor: index() === 0 ? C.accent : C.faint,
                          }}
                        />
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Text style={{ color: C.text, fontSize: 14.5, fontWeight: 600 }}>{`v${item().version}`}</Text>
                          <If when={index() === 0}>
                            <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5, backgroundColor: C.accentSoft }}>
                              <Text style={{ color: C.accent, fontSize: 11 }}>最新</Text>
                            </View>
                          </If>
                          <Text style={{ color: C.faint, fontSize: 12 }}>{item().date}</Text>
                        </View>
                        <View style={{ marginTop: 4, gap: 2 }}>
                          <Each of={item().notes} key={(note) => note}>
                            {(note) => (
                              <Text style={{ color: C.dim, fontSize: 13.5, lineHeight: 19 }}>{`· ${note()}`}</Text>
                            )}
                          </Each>
                        </View>
                      </View>
                    )}
                  </Each>
                </View>
              </If>
            </View>

            <View style={{ width: 230, flexShrink: 0, gap: 10 }}>
              <View
                style={{
                  padding: 14,
                  borderRadius: 16,
                  backgroundColor: C.card,
                  boxShadow: `0 1px 2px ${C.shadow}`,
                  gap: 6,
                }}
              >
                <Text style={{ marginBottom: 2, color: C.dim, fontSize: 12.5, fontWeight: 600 }}>信息</Text>
                <InfoLine label="开发者" value={entry()?.author ?? ''} />
                <InfoLine label="版本" value={entry()?.version ?? ''} />
                <InfoLine label="更新于" value={stats()?.updated ?? ''} />
                <InfoLine label="大小" value={entry() ? sizeText(entry() as MarketPlugin) : '—'} />
                <InfoLine label="许可证" value={stats()?.license ?? ''} />
                <InfoLine label="兼容性" value={entry()?.minRuntime ?? 'Knock 当前运行时'} />
                <If when={!trust().ok && trust().text !== ''}>
                  <InfoLine label="信任" value={trust().text} tone="err" />
                </If>
              </View>
              <View
                style={{
                  padding: 14,
                  borderRadius: 16,
                  backgroundColor: C.card,
                  boxShadow: `0 1px 2px ${C.shadow}`,
                  gap: 7,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                  {renderIcon('shield-check', 14, C.dim, 1.9)}
                  <Text style={{ color: C.dim, fontSize: 12.5, fontWeight: 600 }}>所需权限</Text>
                </View>
                <If
                  when={permissions().length > 0}
                  else={<Text style={{ color: C.faint, fontSize: 12.5 }}>未声明特殊权限</Text>}
                >
                  <Each of={permissions()} key={(permission) => permission}>
                    {(permission) => (
                      <View style={{ flexDirection: 'row', gap: 7, alignItems: 'flex-start' }}>
                        <Text style={{ color: C.faint, fontSize: 12.5, lineHeight: 18 }}>·</Text>
                        <Text style={{ flex: 1, color: C.text, fontSize: 12.5, lineHeight: 18 }}>{permission()}</Text>
                      </View>
                    )}
                  </Each>
                </If>
              </View>
            </View>
          </View>
        </View>
      </Scroll>
    </View>
  )
}

export function MarketView() {
  keymap.bind('down', () => {
    if (!actionsOpen() && !confirmation() && !marketSelected()) moveMarketSelection(2)
  })
  keymap.bind('up', () => {
    if (!actionsOpen() && !confirmation() && !marketSelected()) moveMarketSelection(-2)
  })
  keymap.bind('left', () => {
    if (!actionsOpen() && !confirmation() && !marketSelected()) moveMarketSelection(-1)
  })
  keymap.bind('right', () => {
    if (!actionsOpen() && !confirmation() && !marketSelected()) moveMarketSelection(1)
  })
  keymap.bind('enter', () => {
    if (actionsOpen() || confirmation()) return
    if (marketSelected()) {
      const entry = selectedMarketEntry()
      const plan = selectedMarketPlan()
      if (entry && plan?.ok && !isInstalled(entry) && marketBusy() !== entry.id) void installMarketPlugin(entry)
      return
    }
    const current = marketListCurrent()
    if (current) openEntry(current)
  })
  return (
    <If when={selectedMarketEntry() !== null} else={<MarketList />}>
      <MarketDetail />
    </If>
  )
}
