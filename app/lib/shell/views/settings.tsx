import { appInfo, cleanup, Clipboard, effect, Image, Scroll, Text, View, keymap } from 'nsh'
import type { JSX } from 'nsh'
import { Input } from 'nsh/base'
import appIcon from '../../../assets/icon.png'
import { renderIcon, type IconName } from '../../icons'
import {
  appSettings,
  confirmation,
  dataRoot,
  hotkeyErrors,
  hotkeyRecording,
  plugins,
  settingsPage,
  settingsTab,
  showToast,
  type SettingsTab,
} from '../state'
import { MATERIAL_OPACITY_RANGE } from '../../app-settings'
import { C } from '../theme'
import { closeSettings, saveSettings, setDraftValue } from '../settings'
import { commandRecords, isPluginEnabled, previewAppSetting, setAppSetting } from '../data'
import { setLaunchAtLoginEnabled, setPluginEnabledAndApply } from '../background'
import { validateHotkey } from '../hotkey-plan'
import { BackButton, DevLabel, FieldControl, HotkeyRecorder, PageHeader, PluginIconTile, SelectControl, SliderControl, Toggle } from '../components'
import { uninstall } from '../install'
import { openMarket } from '../market'
import { checkForUpdates } from '../updates'
import type { LayoutDensity, ThemePreference } from '../../app-settings'

const TABS: { id: SettingsTab; label: string; icon: IconName }[] = [
  { id: 'general', label: '通用', icon: 'sliders-horizontal' },
  { id: 'appearance', label: '外观', icon: 'palette' },
  { id: 'hotkeys', label: '快捷键', icon: 'keyboard' },
  { id: 'plugins', label: '插件', icon: 'puzzle' },
  { id: 'about', label: '关于', icon: 'info' },
]

function Group(props: { title?: string | (() => string); children?: JSX.Element | JSX.Element[] }) {
  const title = () => (typeof props.title === 'function' ? props.title() : (props.title ?? ''))
  return (
    <View style={{ marginBottom: 20 }}>
      <If when={title() !== ''}>
        <Text style={{ marginBottom: 8, paddingHorizontal: 4, color: C.dim, fontSize: 12.5, fontWeight: 600 }}>
          {title()}
        </Text>
      </If>
      <View
        style={{
          backgroundColor: C.card,
          borderRadius: 16,
          overflow: 'hidden',
          boxShadow: `0 1px 2px ${C.shadow}`,
        }}
      >
        {props.children ?? null}
      </View>
    </View>
  )
}

function Row(props: { label: string; desc?: string; first?: boolean; children?: JSX.Element | null; onPress?: () => void }) {
  return (
    <View
      onPress={props.onPress}
      hoverStyle={props.onPress ? { backgroundColor: C.hover } : undefined}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderTopWidth: props.first ? 0 : 1,
        borderTopColor: C.hairline,
      }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: C.text, fontSize: 14.5, fontWeight: 500 }}>{props.label}</Text>
        <If when={Boolean(props.desc)}>
          <Text style={{ marginTop: 1, color: C.dim, fontSize: 12.5, lineHeight: 17 }}>{props.desc ?? ''}</Text>
        </If>
      </View>
      <View style={{ flexShrink: 0 }}>{props.children ?? null}</View>
    </View>
  )
}

function commandTitles(): Record<string, string> {
  return Object.fromEntries(commandRecords().map((item) => [item.record.id, item.record.title]))
}

function HotkeyCell(props: {
  value: () => string[]
  onChange: (keys: string[]) => void
  validate: (keys: string[]) => string | null
  errorKey: string
  placeholder?: string
}) {
  return (
    <HotkeyRecorder
      value={props.value}
      onChange={props.onChange}
      validate={props.validate}
      error={() => hotkeyErrors()[props.errorKey] ?? ''}
      placeholder={props.placeholder}
    />
  )
}

function PillButton(props: { label: string; primary?: boolean; onPress: () => void }) {
  return (
    <View
      role="button"
      accessibilityLabel={props.label}
      onPress={props.onPress}
      hoverStyle={{ opacity: 0.82 }}
      activeStyle={{ scale: 0.97 }}
      style={{
        paddingHorizontal: 15,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: props.primary ? C.text : C.chip,
      }}
    >
      <Text style={{ color: props.primary ? C.onInvert : C.text, fontSize: 13, fontWeight: 500 }}>
        {props.label}
      </Text>
    </View>
  )
}

function versionLine(): string {
  const info = appInfo()
  const version = info.version ? `版本 ${info.version}` : '开发版本'
  const build = info.build ? ` (build ${info.build})` : ''
  return `${version}${build}`
}

function copyDiagnostics() {
  const info = appInfo()
  void Clipboard.writeText(`Knock ${info.version ?? 'dev'}${info.build ? `+${info.build}` : ''}\n数据目录 ${dataRoot ?? '无'}`)
    .then(() => showToast('已复制诊断信息'))
    .catch((error) => showToast(`复制失败：${String(error)}`, 'err'))
}

function GeneralTab() {
  return (
    <>
      <Group title="启动">
        <Row
          first
          label="全局快捷键"
          desc="在任意位置唤起启动器。点击后按下新的组合键，Delete 清除。"
        >
          <HotkeyCell
            value={() => appSettings().hotkey}
            onChange={(keys) => setAppSetting('hotkey', keys)}
            validate={(keys) =>
              validateHotkey(
                keys,
                'launcher',
                appSettings().hotkey,
                appSettings().hotkeys,
                commandRecords().map((item) => item.record.id),
                'mod+shift+space',
                commandTitles(),
              )
            }
            errorKey="launcher"
          />
        </Row>
        <Row label="登录时启动" desc="开机登录后自动在后台运行">
          <Toggle
            label="登录时启动"
            checked={() => appSettings().launchAtLogin}
            onChange={(value) => void setLaunchAtLoginEnabled(value)}
          />
        </Row>
        <Row label="窗口位置" desc="唤起时窗口出现的位置">
          <SelectControl
            value={() => appSettings().windowPos}
            options={[
              { value: 'center', label: '屏幕居中' },
              { value: 'top', label: '靠近顶部' },
              { value: 'cursor', label: '跟随光标' },
            ]}
            onChange={(value) => setAppSetting('windowPos', value)}
          />
        </Row>
        <Row label="运行命令后隐藏窗口">
          <Toggle
            label="运行命令后隐藏窗口"
            checked={() => appSettings().hideAfterRun}
            onChange={(value) => setAppSetting('hideAfterRun', value)}
          />
        </Row>
        <Row label="失焦时关闭" desc="搜索窗口失去焦点时自动隐藏">
          <Toggle
            label="失焦时关闭"
            checked={() => appSettings().dismissOnBlur}
            onChange={(value) => setAppSetting('dismissOnBlur', value)}
          />
        </Row>
        <Row label="拼音搜索" desc="用全拼和首字母匹配中文标题">
          <Toggle
            label="拼音搜索"
            checked={() => appSettings().pinyinSearch}
            onChange={(value) => setAppSetting('pinyinSearch', value)}
          />
        </Row>
      </Group>
      <Group title="语言与更新">
        <Row
          first
          label="界面语言"
        >
          <SelectControl
            value={() => appSettings().language}
            options={[
              { value: 'zh-CN', label: '简体中文' },
              { value: 'en', label: 'English' },
            ]}
            onChange={(value) => setAppSetting('language', value)}
          />
        </Row>
        <Row label="自动更新插件" desc="有新版本时在后台自动更新">
          <Toggle
            label="自动更新插件"
            checked={() => appSettings().autoUpdate}
            onChange={(value) => setAppSetting('autoUpdate', value)}
          />
        </Row>
        <Row label="匿名使用统计" desc="帮助我们改进产品，不会收集任何个人内容">
          <Toggle
            label="匿名使用统计"
            checked={() => appSettings().analytics}
            onChange={(value) => setAppSetting('analytics', value)}
          />
        </Row>
      </Group>
      <Group title="服务">
        <Row first label="TinyPNG API Key" desc="用于「TinyPNG 压缩图片」插件">
          <Input
            masked
            value={appSettings().tinypngKey}
            onChange={({ value }) => setAppSetting('tinypngKey', value)}
            placeholder="粘贴你的 API Key"
            style={{
              width: 176,
              color: C.text,
              fontSize: 13,
              backgroundColor: C.field,
              borderWidth: 1,
              borderColor: C.hairline,
              borderRadius: 8,
              paddingHorizontal: 10,
              paddingVertical: 6,
              placeholderColor: C.faint,
              caretColor: C.text,
            }}
          />
        </Row>
      </Group>
    </>
  )
}

const THEME_OPTIONS: { value: ThemePreference; label: string; bg: string; card: string; line: string }[] = [
  { value: 'light', label: '浅色', bg: '#f6f6f6', card: '#ffffff', line: '#0000001a' },
  { value: 'dark', label: '深色', bg: '#1d1d1f', card: '#2c2c2e', line: '#ffffff26' },
  { value: 'system', label: '跟随系统', bg: 'linear-gradient(90deg, #f6f6f6, #1d1d1f)', card: 'linear-gradient(90deg, #ffffff, #2c2c2e)', line: '#88888826' },
]

function ThemeCard(props: { option: (typeof THEME_OPTIONS)[number] }) {
  const selected = () => appSettings().theme === props.option.value
  return (
    <View
      role="button"
      accessibilityLabel={props.option.label}
      onPress={() => setAppSetting('theme', props.option.value)}
      hoverStyle={selected() ? undefined : { backgroundColor: C.hover }}
      style={{
        flex: 1,
        padding: 8,
        borderRadius: 12,
        borderWidth: 2,
        borderColor: selected() ? C.accent : 'transparent',
        alignItems: 'center',
      }}
    >
      <View
        style={{
          alignSelf: 'stretch',
          height: 58,
          marginBottom: 7,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: C.hairline,
          backgroundColor: props.option.bg === 'linear-gradient(90deg, #f6f6f6, #1d1d1f)' ? undefined : props.option.bg,
          backgroundImage:
            props.option.bg === 'linear-gradient(90deg, #f6f6f6, #1d1d1f)' ? props.option.bg : undefined,
          padding: 10,
          gap: 5,
        }}
      >
        <View
          style={{
            height: 12,
            borderRadius: 4,
            backgroundColor:
              props.option.card === 'linear-gradient(90deg, #ffffff, #2c2c2e)' ? undefined : props.option.card,
            backgroundImage:
              props.option.card === 'linear-gradient(90deg, #ffffff, #2c2c2e)' ? props.option.card : undefined,
          }}
        />
        <View style={{ height: 7, width: '66%', borderRadius: 3, backgroundColor: props.option.line }} />
        <View style={{ height: 7, width: '50%', borderRadius: 3, backgroundColor: props.option.line }} />
      </View>
      <Text style={{ color: C.text, fontSize: 13 }}>{props.option.label}</Text>
    </View>
  )
}

function SliderRow(props: {
  label: string
  desc?: string
  value: () => number
  range: { min: number; max: number }
  format: (value: number) => string
  setting: 'materialOpacity'
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderTopWidth: 1,
        borderTopColor: C.hairline,
      }}
    >
      <View style={{ width: 232, flexShrink: 0 }}>
        <Text style={{ color: C.text, fontSize: 14.5, fontWeight: 500 }}>{props.label}</Text>
        <If when={Boolean(props.desc)}>
          <Text style={{ marginTop: 1, color: C.dim, fontSize: 12.5, lineHeight: 17 }}>{props.desc ?? ''}</Text>
        </If>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <SliderControl
          label={props.label}
          value={props.value}
          min={props.range.min}
          max={props.range.max}
          onChange={(value) => previewAppSetting(props.setting, value)}
          onChangeEnd={(value) => setAppSetting(props.setting, value)}
        />
      </View>
      <Text style={{ width: 52, textAlign: 'right', color: C.dim, fontSize: 14 }}>{props.format(props.value())}</Text>
    </View>
  )
}

function AppearanceTab() {
  return (
    <>
      <Group title="主题">
        <View style={{ flexDirection: 'row', gap: 12, padding: 14 }}>
          <Each of={THEME_OPTIONS} key={(option) => option.value}>
            {(option) => <ThemeCard option={option()} />}
          </Each>
        </View>
        <Row label="液态玻璃" desc="使用系统的液态玻璃材质；关闭后只保留模糊背景">
          <Toggle
            label="液态玻璃"
            checked={() => appSettings().glassEffect}
            onChange={(value) => setAppSetting('glassEffect', value)}
          />
        </Row>
        <SliderRow
          label="材质不透明度"
          desc="降低后可透出更多桌面壁纸"
          value={() => appSettings().materialOpacity}
          range={MATERIAL_OPACITY_RANGE}
          format={(value) => `${value}%`}
          setting="materialOpacity"
        />
      </Group>
      <Group title="列表">
        <Row first label="行高">
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              borderRadius: 10,
              backgroundColor: C.chip,
              padding: 2,
              gap: 2,
            }}
          >
            <Each
              of={[
                { value: 'comfortable' as LayoutDensity, label: '舒适' },
                { value: 'compact' as LayoutDensity, label: '紧凑' },
              ]}
              key={(option) => option.value}
            >
              {(option) => (
                <View
                  role="button"
                  accessibilityLabel={option().label}
                  onPress={() => setAppSetting('density', option().value)}
                  style={{
                    height: 26,
                    paddingHorizontal: 11,
                    borderRadius: 8,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: appSettings().density === option().value ? C.card : 'transparent',
                    boxShadow: appSettings().density === option().value ? `0 1px 3px ${C.shadow}` : undefined,
                  }}
                >
                  <Text
                    style={{
                      color: appSettings().density === option().value ? C.text : C.dim,
                      fontSize: 13,
                      fontWeight: appSettings().density === option().value ? 500 : 400,
                    }}
                  >
                    {option().label}
                  </Text>
                </View>
              )}
            </Each>
          </View>
        </Row>
        <Row label="显示命令说明" desc="在命令名称旁显示灰色说明文字">
          <Toggle
            label="显示命令说明"
            checked={() => appSettings().showSubtitle}
            onChange={(value) => setAppSetting('showSubtitle', value)}
          />
        </Row>
        <Row label="显示命令来源" desc="在每一行右侧显示所属插件名称">
          <Toggle
            label="显示命令来源"
            checked={() => appSettings().showSource}
            onChange={(value) => setAppSetting('showSource', value)}
          />
        </Row>
      </Group>
    </>
  )
}

function HotkeysTab() {
  return (
    <Group title="命令快捷键">
      <Each of={commandRecords()} key={(item) => item.record.id}>
        {(item, index) => (
          <Row
            first={index() === 0}
            label={item().record.title}
            desc={item().record.subtitle ?? item().record.description ?? item().record.pluginName}
          >
            <HotkeyCell
              value={() => appSettings().hotkeys[item().record.id] ?? []}
              onChange={(keys) => setAppSetting('hotkeys', { ...appSettings().hotkeys, [item().record.id]: keys })}
              validate={(keys) =>
                validateHotkey(
                  keys,
                  { id: item().record.id },
                  appSettings().hotkey,
                  appSettings().hotkeys,
                  commandRecords().map((entry) => entry.record.id),
                  'mod+shift+space',
                  commandTitles(),
                )
              }
              errorKey={item().record.id}
              placeholder="未设置"
            />
          </Row>
        )}
      </Each>
    </Group>
  )
}

function PluginsTab() {
  return (
    <>
      <Group title={() => `已安装（${plugins().length}）`}>
        <If when={plugins().length === 0}>
          <View style={{ paddingHorizontal: 16, paddingVertical: 36, alignItems: 'center' }}>
            <Text style={{ color: C.dim, fontSize: 13 }}>还没有安装任何插件</Text>
          </View>
        </If>
        <Each of={plugins()} key={(plugin) => plugin.package.manifest.id}>
          {(plugin, index) => (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                paddingHorizontal: 16,
                paddingVertical: 11,
                borderTopWidth: index() === 0 ? 0 : 1,
                borderTopColor: C.hairline,
              }}
            >
              <PluginIconTile
                plugin={plugin()}
                icon={plugin().package.manifest.icon}
                size={36}
                gradient
                id={plugin().package.manifest.id}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text
                    style={{
                      color: C.text,
                      fontSize: 14.5,
                      fontWeight: 500,
                      numberOfLines: 1,
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {plugin().package.manifest.title}
                  </Text>
                  <If when={plugin().dev !== undefined}>
                    <DevLabel />
                  </If>
                </View>
                <Text style={{ marginTop: 1, color: C.dim, fontSize: 12.5 }}>
                  {`v${plugin().package.manifest.version} · ${plugin().package.manifest.commands.length} 条命令`}
                </Text>
              </View>
              <Toggle
                label={`启用 ${plugin().package.manifest.title}`}
                checked={() => isPluginEnabled(plugin().package.manifest.id)}
                onChange={(value) => setPluginEnabledAndApply(plugin().package.manifest.id, value)}
              />
              <If when={plugin().dev === undefined}>
                <View
                  role="button"
                  accessibilityLabel={`卸载 ${plugin().package.manifest.title}`}
                  onPress={() =>
                    confirmation.set({
                      title: '卸载插件',
                      message: `确定卸载「${plugin().package.manifest.title}」？它的命令、设置和偏好都会移除。`,
                      confirmLabel: '卸载',
                      onConfirm: () => void uninstall({ plugin: plugin() }),
                    })
                  }
                  hoverStyle={{ backgroundColor: C.errSoft }}
                  style={{ width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }}
                >
                  {renderIcon('trash', 15, C.faint, 1.8)}
                </View>
              </If>
            </View>
          )}
        </Each>
      </Group>
      <View
        role="button"
        accessibilityLabel="前往插件市场获取更多"
        onPress={openMarket}
        hoverStyle={{ backgroundColor: C.hover }}
        style={{
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: C.hairline,
          borderRadius: 16,
          paddingVertical: 11,
          alignItems: 'center',
        }}
      >
        <Text style={{ color: C.dim, fontSize: 13.5 }}>+ 前往插件市场获取更多</Text>
      </View>
    </>
  )
}

function AboutTab() {
  return (
    <View style={{ alignItems: 'center', paddingTop: 22 }}>
      <View
        style={{
          width: 80,
          height: 80,
          borderRadius: 22,
          overflow: 'hidden',
          boxShadow: `0 12px 30px ${C.shadow}`,
        }}
      >
        <Image src={appIcon} style={{ width: 80, height: 80, objectFit: 'cover' }} />
      </View>
      <Text style={{ marginTop: 14, color: C.text, fontSize: 22, fontWeight: 600 }}>Knock</Text>
      <Text style={{ marginTop: 3, color: C.dim, fontSize: 13 }}>{versionLine()}</Text>
      <View style={{ marginTop: 20, flexDirection: 'row', gap: 8 }}>
        <PillButton label="检查更新" primary onPress={() => void checkForUpdates(true)} />
        <PillButton label="复制诊断信息" onPress={copyDiagnostics} />
      </View>
      <Text style={{ marginTop: 26, color: C.faint, fontSize: 12 }}>© 2026 Knock. 保留所有权利。</Text>
    </View>
  )
}

function GeneralSettings() {
  return (
    <View style={{ flex: 1 }}>
      <View style={{ height: 72, flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20 }}>
        <BackButton onPress={closeSettings} />
        <Text style={{ flex: 1, minWidth: 0, color: C.text, fontSize: 20, fontWeight: 600, letterSpacing: -0.2 }}>
          设置
        </Text>
      </View>
      <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.hairline }}>
        <View style={{ width: 190, flexShrink: 0, gap: 2, paddingHorizontal: 10, paddingTop: 10, paddingBottom: 8 }}>
          <Each of={TABS} key={(tab) => tab.id}>
            {(tab) => (
              <View
                role="button"
                accessibilityLabel={tab().label}
                accessibilityState={{ selected: settingsTab() === tab().id }}
                onPress={() => settingsTab.set(tab().id)}
                hoverStyle={settingsTab() === tab().id ? undefined : { backgroundColor: C.hover }}
                style={{
                  height: 40,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  paddingHorizontal: 12,
                  borderRadius: 12,
                  backgroundColor: settingsTab() === tab().id ? C.card : 'transparent',
                  boxShadow: settingsTab() === tab().id ? `0 1px 4px ${C.shadow}` : undefined,
                }}
              >
                {renderIcon(tab().icon, 18, settingsTab() === tab().id ? C.accent : C.dim, 1.9)}
                <Text
                  style={{
                    color: settingsTab() === tab().id ? C.text : C.dim,
                    fontSize: 14,
                    fontWeight: 500,
                  }}
                >
                  {tab().label}
                </Text>
              </View>
            )}
          </Each>
        </View>
        <Scroll style={{ flex: 1, minWidth: 0 }}>
          <View style={{ paddingHorizontal: 28, paddingTop: 12, paddingBottom: 112, maxWidth: 680, width: '100%' }}>
            <If when={settingsTab() === 'general'}>
              <GeneralTab />
            </If>
            <If when={settingsTab() === 'appearance'}>
              <AppearanceTab />
            </If>
            <If when={settingsTab() === 'hotkeys'}>
              <HotkeysTab />
            </If>
            <If when={settingsTab() === 'plugins'}>
              <PluginsTab />
            </If>
            <If when={settingsTab() === 'about'}>
              <AboutTab />
            </If>
          </View>
        </Scroll>
      </View>
    </View>
  )
}

function PluginSettings() {
  const title = () => `${settingsPage()?.plugin.package.manifest.title ?? ''} 设置`
  const meta = () => {
    const page = settingsPage()
    if (!page) return ''
    const manifest = page.plugin.package.manifest
    return page.plugin.dev ? `${manifest.id} · 开发中` : manifest.id
  }
  return (
    <View style={{ flex: 1 }}>
      <PageHeader title={title()} meta={meta()} onBack={closeSettings} />
      <Scroll style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 112 }}>
          <Each of={settingsPage()?.scopes ?? []} key={(scope) => scope.key}>
            {(scope) => (
              <Group title={scope().title}>
                <Each of={scope().definitions} key={(definition) => definition.name}>
                  {(definition, index) => (
                    <View
                      style={{
                        paddingHorizontal: 16,
                        paddingVertical: 11,
                        borderTopWidth: index() === 0 ? 0 : 1,
                        borderTopColor: C.hairline,
                      }}
                    >
                      <FieldControl
                        definition={definition()}
                        value={() => settingsPage()?.draft[scope().key]?.[definition().name] ?? ''}
                        onChange={(value) => setDraftValue(scope().key, definition().name, value)}
                      />
                    </View>
                  )}
                </Each>
              </Group>
            )}
          </Each>
          <If when={(settingsPage()?.error ?? '') !== ''}>
            <Text style={{ color: C.err, fontSize: 12, paddingHorizontal: 4 }}>{settingsPage()?.error ?? ''}</Text>
          </If>
        </View>
      </Scroll>
    </View>
  )
}

export function SettingsView() {
  effect(() => {
    if (hotkeyRecording()) return
    const off = keymap.bind('enter', () => {
      if (settingsPage()) void saveSettings()
    })
    cleanup(() => off())
  })
  return (
    <If when={settingsPage() !== null} else={<GeneralSettings />}>
      <PluginSettings />
    </If>
  )
}
