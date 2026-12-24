import { Image, keymap, Scroll, signal, Text, View } from 'nsh'
import { findShortcutConflicts, normalizeShortcut, shortcutKeycaps } from '../../plugins/actions'
import { renderIcon, type IconName } from '../../icons'
import { C, glass } from '../theme'
import {
  actionsOpen,
  confirmation,
  dockOpen,
  marketBusy,
  marketNotice,
  marketSelected,
  panelSections,
  plugins,
  resetLauncher,
  running,
  settingsPage,
  toast,
  view,
  viewFilter,
  viewFilterOpen,
} from '../state'
import { currentRow, runRow } from '../commands'
import { acceptConfirm, closeConfirm, toggleViewActions } from '../actions'
import { resolvePluginIcon } from '../plugin-icons'
import {
  viewActionTriggered,
  viewFilterChanged,
  viewPrimaryAction,
} from '../view-bars'
import {
  installMarketPlugin,
  installedVersionOf,
  marketListCurrent,
  openMarket,
  selectedMarketEntry,
  selectedMarketPlan,
} from '../market'
import { openPluginCenter, pluginCenterSettings, selectedPlugin } from '../plugin-center'
import { closeSettings, openGeneralSettings, saveSettings, settingsScopes } from '../settings'
import type { PanelEntry } from '../types'
import { uninstall } from '../install'
import { UpdatePill } from '../update-pill'
import { ActionButton, keycap } from './primitives'

type FooterPrimary = { label: string; keys?: string[]; run: () => void }

function footerPrimary(): FooterPrimary | null {
  if (running()) return null
  const currentView = view()
  if (currentView === 'launcher') {
    const row = currentRow()
    if (!row) return null
    return { label: '运行命令', keys: ['↵'], run: () => runRow(row) }
  }
  if (currentView === 'market') {
    if (marketSelected()) {
      const entry = selectedMarketEntry()
      if (!entry) return null
      const busy = marketBusy() === entry.id
      const installed = installedVersionOf(entry.id)
      const plan = selectedMarketPlan()
      if (installed) {
        if (plan?.ok && plan.action === 'update') {
          return { label: busy ? '处理中…' : '更新', keys: ['↵'], run: () => { if (!busy) void installMarketPlugin(entry) } }
        }
        return {
          label: '卸载插件',
          keys: ['↵'],
          run: () =>
            confirmation.set({
              title: '卸载插件',
              message: `确定卸载「${entry.title}」？它的命令、设置和偏好都会移除。`,
              confirmLabel: '卸载',
              onConfirm: () => {
                const plugin = plugins().find((item) => item.package.manifest.id === entry.id)
                if (plugin) void uninstall({ plugin })
              },
            }),
        }
      }
      if (!plan || !plan.ok) return null
      return {
        label: busy ? '处理中…' : '获取插件',
        keys: ['↵'],
        run: () => {
          if (!busy) void installMarketPlugin(entry)
        },
      }
    }
    const current = marketListCurrent()
    if (!current) return null
    return {
      label: '查看详情',
      keys: ['↵'],
      run: () => {
        marketNotice.set('')
        marketSelected.set(current.id)
      },
    }
  }
  if (currentView === 'plugins') {
    const plugin = selectedPlugin()
    if (plugin && settingsScopes(plugin).length > 0) {
      return { label: '打开设置', run: pluginCenterSettings }
    }
    return null
  }
  if (currentView === 'settings') {
    const page = settingsPage()
    if (page) return { label: '保存', run: () => void saveSettings() }
    return { label: '完成', keys: ['esc'], run: closeSettings }
  }
  return null
}

function hasPrimary(): boolean {
  return footerPrimary() !== null
}

function primaryLabel(): string {
  return footerPrimary()?.label ?? ''
}

function primaryKeys(): string[] {
  return footerPrimary()?.keys ?? []
}

function runPrimary() {
  footerPrimary()?.run()
}

function footerLeftLabel(): string {
  return dockOpen() ? '收起菜单' : '展开菜单'
}

function footerLeftPress() {
  actionsOpen.set(false)
  dockOpen.set(!dockOpen())
}

export function FooterBar() {
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 100, pointerEvents: 'box-none', zIndex: 40 }}>
      <View
        style={{
          position: 'absolute',
          left: 12,
          right: 12,
          bottom: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <View
          testID="footer-left"
          onPress={footerLeftPress}
          hoverStyle={{ backgroundColor: C.card }}
          activeStyle={{ scale: 0.95 }}
          accessibilityLabel={footerLeftLabel()}
          role="button"
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            borderWidth: 1,
            borderColor: C.glassEdge,
            backgroundColor: C.glassSurface,
            boxShadow: `0 6px 24px ${C.shadow}`,
            ...glass('regular'),
            pointerEvents: 'auto',
          }}
        >
          {renderIcon('menu', 19, C.text, 2)}
        </View>
        <UpdatePill />
        <View
          style={{
            height: 44,
            flexShrink: 0,
            flexDirection: 'row',
            alignItems: 'center',
            borderRadius: 22,
            borderWidth: 1,
            borderColor: C.glassEdge,
            backgroundColor: C.glassSurface,
            boxShadow: `0 6px 24px ${C.shadow}`,
            ...glass('regular'),
            paddingHorizontal: 4,
            pointerEvents: 'auto',
          }}
        >
          <If when={hasPrimary()}>
            <View
              role="button"
              accessibilityLabel={primaryLabel()}
              onPress={runPrimary}
              hoverStyle={{ backgroundColor: C.hover }}
              activeStyle={{ scale: 0.96 }}
              style={{
                height: 36,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: 12,
                borderRadius: 18,
              }}
            >
              <Text style={{ color: C.text, fontSize: 14, fontWeight: 500 }}>{primaryLabel()}</Text>
              <Each of={primaryKeys()} key={(key) => key}>
                {(key) => keycap(key())}
              </Each>
            </View>
            <View style={{ width: 1, height: 16, backgroundColor: C.hairline }} />
          </If>
          <View
            role="button"
            accessibilityLabel="操作"
            onPress={() => toggleViewActions()}
            hoverStyle={{ backgroundColor: C.hover }}
            activeStyle={{ scale: 0.96 }}
            style={{
              height: 36,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingHorizontal: 12,
              borderRadius: 18,
              backgroundColor: actionsOpen() ? C.hover : 'transparent',
            }}
          >
            <Text style={{ color: C.text, fontSize: 14, fontWeight: 500 }}>操作</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              {keycap('⌘')}
              {keycap('K')}
            </View>
          </View>
        </View>
      </View>
    </View>
  )
}

export function Footer() {
  return null
}

function commandPrimary(): { index: number; title: string; keys: string[] } | null {
  return viewPrimaryAction()
}

export function CommandFooter() {
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 100, pointerEvents: 'box-none', zIndex: 40 }}>
      <View
        style={{
          position: 'absolute',
          left: 12,
          right: 12,
          bottom: 12,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: 10,
        }}
      >
        <View
          style={{
            height: 44,
            flexShrink: 0,
            flexDirection: 'row',
            alignItems: 'center',
            borderRadius: 22,
            borderWidth: 1,
            borderColor: C.glassEdge,
            backgroundColor: C.glassSurface,
            boxShadow: `0 6px 24px ${C.shadow}`,
            ...glass('regular'),
            paddingHorizontal: 4,
            pointerEvents: 'auto',
          }}
        >
          <If when={commandPrimary() !== null}>
            <View
              role="button"
              accessibilityLabel={commandPrimary()?.title ?? ''}
              onPress={() => {
                const primary = commandPrimary()
                if (primary) viewActionTriggered(primary.index)
              }}
              hoverStyle={{ backgroundColor: C.hover }}
              activeStyle={{ scale: 0.96 }}
              style={{
                height: 36,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: 12,
                borderRadius: 18,
              }}
            >
              <Text style={{ color: C.text, fontSize: 14, fontWeight: 500 }}>{commandPrimary()?.title ?? ''}</Text>
              <Each of={commandPrimary()?.keys ?? []} key={(key) => key}>
                {(key) => keycap(key())}
              </Each>
            </View>
            <View style={{ width: 1, height: 16, backgroundColor: C.hairline }} />
          </If>
          <View
            role="button"
            accessibilityLabel="操作"
            onPress={() => toggleViewActions()}
            hoverStyle={{ backgroundColor: C.hover }}
            activeStyle={{ scale: 0.96 }}
            style={{
              height: 36,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingHorizontal: 12,
              borderRadius: 18,
              backgroundColor: actionsOpen() ? C.hover : 'transparent',
            }}
          >
            <Text style={{ color: C.text, fontSize: 14, fontWeight: 500 }}>操作</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              {keycap('⌘')}
              {keycap('K')}
            </View>
          </View>
        </View>
      </View>
    </View>
  )
}

export function MenuButton() {
  return (
    <View
      onPress={() => {
        actionsOpen.set(false)
        dockOpen.set(!dockOpen())
      }}
      activeStyle={{ scale: 0.95 }}
      accessibilityLabel={dockOpen() ? '收起菜单' : '展开菜单'}
      role="button"
      accessibilityState={{ expanded: dockOpen() }}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        borderWidth: 1,
        borderColor: C.glassEdge,
        backgroundColor: C.glassSurface,
        boxShadow: `0 6px 24px ${C.shadow}`,
        ...glass('regular'),
      }}
    >
      {renderIcon('menu', 19, C.text, 2)}
    </View>
  )
}

type NavItem = {
  id: string
  title: string
  keys?: string[]
  icon: IconName
  danger?: boolean
  section?: string
  note?: string
  run: () => void
}

function navigationItems(): NavItem[] {
  return [
    { id: 'launcher', title: '搜索与命令', keys: ['⌘', '1'], icon: 'search', run: () => resetLauncher() },
    { id: 'market', title: '插件市场', keys: ['⌘', '2'], icon: 'store', run: openMarket },
    { id: 'plugins', title: '插件管理', keys: ['⌘', '3'], icon: 'puzzle', run: openPluginCenter },
    { id: 'settings', title: '设置', keys: ['⌘', ','], icon: 'settings', run: openGeneralSettings },
  ]
}

function MenuPanel(props: {
  title: string
  side: 'left' | 'right'
  items: NavItem[]
  index: () => number
  onIndex: (value: number) => void
  onClose: () => void
}) {
  const current = () => Math.min(props.index(), Math.max(props.items.length - 1, 0))
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 30 }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={props.onClose} />
      <View
        onPress={() => {}}
        style={{
          position: 'absolute',
          bottom: 66,
          ...(props.side === 'left' ? { left: 12 } : { right: 12 }),
          width: 300,
          backgroundColor: C.glassSurface,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: C.glassEdge,
          paddingHorizontal: 6,
          paddingTop: 4,
          paddingBottom: 4,
          overflow: 'hidden',
          boxShadow: `0 20px 50px ${C.shadow}`,
          ...glass('regular'),
        }}
      >
        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4 }}>
          <Text style={{ color: C.dim, fontSize: 12, fontWeight: 600 }}>{props.title}</Text>
        </View>
        <Scroll scrollbar={false} style={{ maxHeight: 252 }}>
          <View style={{ gap: 2 }}>
            <Each of={props.items} key={(item) => item.id}>
              {(item, position) => (
                <View style={{ gap: 2 }}>
                  <If
                    when={
                      Boolean(item().section) &&
                      (position() === 0 || props.items[position() - 1]?.section !== item().section)
                    }
                  >
                    <View style={{ paddingHorizontal: 10, paddingTop: position() === 0 ? 4 : 8, paddingBottom: 2 }}>
                      <Text style={{ color: C.faint, fontSize: 11, fontWeight: 600 }}>{item().section ?? ''}</Text>
                    </View>
                  </If>
                  <View
                    role="button"
                    accessibilityLabel={item().keys ? `${item().title} ${item().keys!.join(' ')}` : item().title}
                    onPress={() => {
                      props.onIndex(position())
                      props.onClose()
                      item().run()
                    }}
                    hoverStyle={current() === position() ? undefined : { backgroundColor: C.hover }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      height: 36,
                      paddingHorizontal: 10,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: current() === position() ? C.hairline : 'transparent',
                      backgroundColor: current() === position() ? C.rowActive : 'transparent',
                    }}
                  >
                    {renderIcon(item().icon, 16, item().danger ? C.err : C.dim, 1.8)}
                    <Text style={{ flex: 1, color: item().danger ? C.err : C.text, fontSize: 14 }}>{item().title}</Text>
                    <If when={Boolean(item().note)}>
                      <Text style={{ color: C.err, fontSize: 11 }}>{item().note ?? ''}</Text>
                    </If>
                    <If when={!item().note && (item().keys?.length ?? 0) > 0}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Each of={item().keys ?? []} key={(key, keyIndex) => `${keyIndex}:${key}`}>
                          {(key) => keycap(key(), true)}
                        </Each>
                      </View>
                    </If>
                  </View>
                </View>
              )}
            </Each>
          </View>
        </Scroll>
      </View>
    </View>
  )
}

export function NavigationMenu() {
  const index = signal(0)
  const items = navigationItems()
  keymap.bind('down', () => {
    if (!dockOpen()) return
    index.set((Math.min(index(), items.length - 1) + 1) % items.length)
  }, { when: 'always' })
  keymap.bind('up', () => {
    if (!dockOpen()) return
    index.set((Math.min(index(), items.length - 1) - 1 + items.length) % items.length)
  }, { when: 'always' })
  keymap.bind('enter', () => {
    if (!dockOpen()) return
    const item = items[Math.min(index(), Math.max(items.length - 1, 0))]
    if (!item) return
    dockOpen.set(false)
    item.run()
  })
  return (
    <MenuPanel
      title="导航"
      side="left"
      items={items}
      index={index}
      onIndex={(value) => index.set(value)}
      onClose={() => dockOpen.set(false)}
    />
  )
}

export const SHORTCUT_CONFLICT_LABELS: Record<string, string> = {
  invalid: '快捷键无效',
  reserved: '快捷键冲突',
  duplicate: '快捷键重复',
}

export function ActionsPanel() {
  const sections = panelSections()
  const entries = sections.flatMap((section) => section.entries)
  const sectionOf = new Map<PanelEntry, string>()
  for (const section of sections) {
    if (!section.title) continue
    for (const entry of section.entries) sectionOf.set(entry, section.title)
  }
  const conflicts = findShortcutConflicts(entries)
  const conflictFor = new Map<PanelEntry, string>()
  for (const conflict of conflicts) {
    const entry = entries[conflict.index]
    if (entry) conflictFor.set(entry, SHORTCUT_CONFLICT_LABELS[conflict.reason] ?? '快捷键冲突')
  }
  entries.forEach((entry) => {
    if (!entry.shortcut || conflictFor.has(entry)) return
    const keystroke = normalizeShortcut(entry.shortcut)
    if (!keystroke) return
    keymap.bind(
      keystroke,
      () => {
        actionsOpen.set(false)
        entry.run()
      },
      { when: 'always' },
    )
  })
  const index = signal(0)
  const current = () => Math.min(index(), Math.max(entries.length - 1, 0))
  const run = (entry: PanelEntry) => {
    actionsOpen.set(false)
    entry.run()
  }
  keymap.bind('down', () => {
    if (!actionsOpen()) return
    index.set((Math.min(index(), entries.length - 1) + 1) % entries.length)
  }, { when: 'always' })
  keymap.bind('up', () => {
    if (!actionsOpen()) return
    index.set((Math.min(index(), entries.length - 1) - 1 + entries.length) % entries.length)
  }, { when: 'always' })
  keymap.bind('enter', () => {
    if (!actionsOpen()) return
    const item = entries[current()]
    if (item) run(item)
  })
  return (
    <MenuPanel
      title="操作"
      side="right"
      items={entries.map((entry, position) => ({
        id: `${position}:${entry.title}`,
        title: entry.title,
        keys: entry.keys ?? (entry.shortcut ? shortcutKeycaps(entry.shortcut) : undefined),
        icon: entry.icon ?? 'play',
        danger: entry.danger,
        section: sections.length > 1 ? sectionOf.get(entry) : undefined,
        note: conflictFor.get(entry),
        run: () => run(entry),
      }))}
      index={index}
      onIndex={(value) => index.set(value)}
      onClose={() => actionsOpen.set(false)}
    />
  )
}

function renderFilterIcon(icon: string | undefined) {
  if (!icon) return null
  const spec = resolvePluginIcon(running()?.plugin ?? null, icon)
  if (spec.kind === 'icon') return renderIcon(spec.name, 15, C.dim, 1.8)
  if (spec.kind === 'image') {
    return <Image src={spec.src} style={{ width: 16, height: 16, borderRadius: 4, objectFit: 'cover' }} />
  }
  return <Text style={{ color: C.dim, fontSize: 13, fontWeight: 600 }}>{spec.text}</Text>
}

export function ViewFilterPanel() {
  const filter = viewFilter()
  if (!filter || !viewFilterOpen()) return null
  const items = filter.items
  const initial = Math.max(
    0,
    items.findIndex((item) => item.value === filter.value),
  )
  const index = signal(initial)
  const current = () => Math.min(index(), Math.max(items.length - 1, 0))
  keymap.bind(
    'down',
    () => {
      if (!viewFilterOpen() || items.length === 0) return
      index.set((current() + 1) % items.length)
    },
    { when: 'always' },
  )
  keymap.bind(
    'up',
    () => {
      if (!viewFilterOpen() || items.length === 0) return
      index.set((current() - 1 + items.length) % items.length)
    },
    { when: 'always' },
  )
  keymap.bind(
    'enter',
    () => {
      if (!viewFilterOpen() || items.length === 0) return
      const item = items[current()]
      if (item) viewFilterChanged(item.value)
    },
    { when: 'always' },
  )
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 35 }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => viewFilterOpen.set(false)} />
      <View
        onPress={() => {}}
        style={{
          position: 'absolute',
          top: 62,
          right: 12,
          width: 260,
          backgroundColor: C.glassSurface,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: C.glassEdge,
          paddingHorizontal: 6,
          paddingTop: 4,
          paddingBottom: 4,
          overflow: 'hidden',
          boxShadow: `0 20px 50px ${C.shadow}`,
          ...glass('regular'),
        }}
      >
        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4 }}>
          <Text style={{ color: C.dim, fontSize: 12, fontWeight: 600 }}>{filter.tooltip}</Text>
        </View>
        <Scroll scrollbar={false} style={{ maxHeight: 260 }}>
          <View style={{ gap: 2 }}>
            <Each of={items} key={(item) => item.value}>
              {(item, position) => (
                <View style={{ gap: 2 }}>
                  <If
                    when={
                      Boolean(item().section) &&
                      (position() === 0 || items[position() - 1]?.section !== item().section)
                    }
                  >
                    <View style={{ paddingHorizontal: 10, paddingTop: position() === 0 ? 4 : 8, paddingBottom: 2 }}>
                      <Text style={{ color: C.faint, fontSize: 11, fontWeight: 600 }}>{item().section ?? ''}</Text>
                    </View>
                  </If>
                  <View
                    role="button"
                    accessibilityLabel={item().title}
                    onPress={() => viewFilterChanged(item().value)}
                    hoverStyle={current() === position() ? undefined : { backgroundColor: C.hover }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      height: 34,
                      paddingHorizontal: 10,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: current() === position() ? C.hairline : 'transparent',
                      backgroundColor: current() === position() ? C.rowActive : 'transparent',
                    }}
                  >
                    {renderFilterIcon(item().icon)}
                    <Text style={{ flex: 1, color: C.text, fontSize: 13 }}>{item().title}</Text>
                    <If when={item().value === filter.value}>
                      {renderIcon('check', 14, C.accent, 2.2)}
                    </If>
                  </View>
                </View>
              )}
            </Each>
          </View>
        </Scroll>
      </View>
    </View>
  )
}

export function ConfirmDialog() {
  const dialog = confirmation()
  if (!dialog) return null
  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#00000040',
        zIndex: 60,
      }}
    >
      <View
        style={{
          width: 380,
          backgroundColor: C.glassSurface,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: C.glassEdge,
          padding: 20,
          gap: 12,
          boxShadow: `0 20px 50px ${C.shadow}`,
          ...glass('regular'),
        }}
      >
        <Text style={{ color: C.text, fontSize: 15, fontWeight: 600 }}>{dialog.title}</Text>
        <Text style={{ color: C.dim, fontSize: 13, lineHeight: 19 }}>{dialog.message}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
          <ActionButton label="取消" onPress={closeConfirm} />
          <ActionButton label={dialog.confirmLabel} primary onPress={acceptConfirm} />
        </View>
      </View>
    </View>
  )
}

export function Toast() {
  const value = toast()
  if (!value) return null
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 88, alignItems: 'center', pointerEvents: 'none' }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: value.tone === 'err' ? C.toastErr : C.toast,
          borderRadius: 999,
          paddingLeft: 10,
          paddingRight: 15,
          paddingVertical: 8,
          boxShadow: `0 8px 24px ${C.shadow}`,
          ...glass('regular'),
        }}
      >
        <View
          style={{
            width: 16,
            height: 16,
            borderRadius: 8,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: value.tone === 'err' ? C.onToastErr + '30' : C.ok,
          }}
        >
          {renderIcon(value.tone === 'err' ? 'x' : 'check', 11, value.tone === 'err' ? C.onToastErr : C.onAccent, 3)}
        </View>
        <Text style={{ color: C.onToast, fontSize: 13 }}>{value.text}</Text>
      </View>
    </View>
  )
}
