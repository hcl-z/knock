import { Scroll, Text, View } from 'nsh'
import { Input } from 'nsh/base'
import type { PluginTrigger } from '../../plugins/types'
import { permissionsForManifest } from '../../plugins/capabilities'
import { iconNameOf, renderIcon } from '../../icons'
import { confirmation, pluginCenterQuery, pluginCenterSelected } from '../state'
import { C } from '../theme'
import {
  PLUGIN_MODE_LABELS,
  backToPluginList,
  closePluginCenter,
  pluginCenterDisconnect,
  pluginCenterList,
  pluginCenterReload,
  pluginCenterRollback,
  pluginCenterSettings,
  pluginCenterUninstall,
  selectedPlugin,
} from '../plugin-center'
import { settingsScopes } from '../settings'
import { ActionsPanel, DevDot, DevLabel, Toast, ViewHeader, iconView } from '../components'

function triggerSummary(trigger: PluginTrigger): string {
  if (trigger.type === 'text') {
    const pattern = trigger.match?.pattern ? ` /${trigger.match.pattern}/` : ''
    const length = trigger.match?.minLength ? ` · ≥${trigger.match.minLength}` : ''
    return `文本${pattern}${length}`
  }
  if (trigger.type === 'files') {
    const kinds = trigger.extensions?.length ? trigger.extensions.join('/') : trigger.fileType === 'directory' ? '目录' : '文件'
    const count = trigger.minLength || trigger.maxLength ? ` · ${trigger.minLength ?? 1}–${trigger.maxLength ?? '∞'} 个` : ''
    return `文件 · ${kinds}${count}`
  }
  if (trigger.type === 'image') return '图片'
  return `窗口 · ${trigger.match.applications.join(' / ')}${trigger.match.title ? ` /${trigger.match.title}/` : ''}`
}

function pluginIcon(icon: string) {
  const name = iconNameOf(icon)
  if (name) return iconView(name)
  const glyph = icon.includes('.') ? icon.slice(icon.lastIndexOf('/') + 1, icon.lastIndexOf('/') + 2).toUpperCase() : icon
  return (
    <View style={{ width: 28, height: 28, borderRadius: 7, backgroundColor: C.field, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: C.text, fontSize: 14, fontWeight: 600 }}>{glyph}</Text>
    </View>
  )
}

function Badge(props: { label: string; tone?: 'accent' | 'dim' | 'ok' }) {
  return (
    <View
      style={{
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 6,
        backgroundColor: props.tone === 'accent' ? C.accentSoft : props.tone === 'ok' ? C.okSoft : C.chip,
      }}
    >
      <Text
        style={{
          color: props.tone === 'accent' ? C.accent : props.tone === 'ok' ? C.ok : C.dim,
          fontSize: 11,
          fontWeight: 600,
        }}
      >
        {props.label}
      </Text>
    </View>
  )
}

export function PluginsView() {
  return (
    <If when={selectedPlugin() !== null} else={<PluginList />}>
      <PluginDetail />
    </If>
  )
}

function PluginList() {
  return (
    <View style={{ flex: 1 }}>
      <ViewHeader title="插件管理" meta={`${pluginCenterList().length} 个插件`} onBack={closePluginCenter} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8 }}>
        {renderIcon('search', 16, C.faint)}
        <Input
          autoFocus
          value={pluginCenterQuery()}
          onChange={({ value }) => pluginCenterQuery.set(value)}
          placeholder="搜索已安装插件…"
          style={{ flex: 1, color: C.text, fontSize: 15, backgroundColor: 'transparent', placeholderColor: C.faint, caretColor: C.text }}
        />
        <View
          onPress={pluginCenterReload}
          style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: C.card }}
        >
          <Text style={{ color: C.text, fontSize: 12 }}>重载</Text>
        </View>
      </View>
      <Scroll style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 8, paddingBottom: 24 }}>
          <If when={pluginCenterList().length === 0}>
            <View style={{ alignItems: 'center', gap: 6, paddingVertical: 42 }}>
              <Text style={{ color: C.dim, fontSize: 14 }}>
                {pluginCenterQuery().trim() ? '没有匹配的插件' : '还没有安装插件'}
              </Text>
              <Text style={{ color: C.faint, fontSize: 12 }}>在插件市场下载，或用 knock dev 连接本地开发插件</Text>
            </View>
          </If>
          <Each of={pluginCenterList()} key={(plugin) => plugin.package.manifest.id}>
            {(plugin) => (
              <View
                onPress={() => pluginCenterSelected.set(plugin().package.manifest.id)}
                hoverStyle={{ backgroundColor: C.hover }}
                accessibilityLabel={plugin().package.manifest.title}
                role="button"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10 }}
              >
                <View style={{ width: 28, height: 28 }}>
                  {pluginIcon(plugin().package.manifest.icon)}
                  <If when={plugin().dev !== undefined}>
                    <DevDot />
                  </If>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={{ color: C.text, fontSize: 15 }}>{plugin().package.manifest.title}</Text>
                    <Text style={{ color: C.faint, fontSize: 12 }}>{`${plugin().package.manifest.version}+${plugin().package.manifest.build}`}</Text>
                    <If when={plugin().dev !== undefined}>
                      <DevLabel />
                    </If>
                  </View>
                  <Text style={{ color: C.dim, fontSize: 12, numberOfLines: 1, textOverflow: 'ellipsis' }}>
                    {plugin().package.manifest.description}
                  </Text>
                </View>
                <Text style={{ color: C.dim, fontSize: 12 }}>{`${plugin().package.manifest.commands.length} 条命令`}</Text>
              </View>
            )}
          </Each>
        </View>
      </Scroll>
      <Toast />
    </View>
  )
}

function CommandCard(props: { title: string; meta: string; description?: string; tags?: string[] }) {
  return (
    <View style={{ padding: 12, borderRadius: 10, backgroundColor: C.card, gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ color: C.text, fontSize: 14, fontWeight: 600 }}>{props.title}</Text>
        <Badge label={props.meta} />
      </View>
      <If when={Boolean(props.description)}>
        <Text style={{ color: C.dim, fontSize: 12 }}>{props.description}</Text>
      </If>
      <If when={(props.tags?.length ?? 0) > 0}>
        <Text style={{ color: C.faint, fontSize: 11 }}>{(props.tags ?? []).join(' · ')}</Text>
      </If>
    </View>
  )
}

function PluginDetail() {
  const plugin = selectedPlugin()
  if (!plugin) return null
  const manifest = plugin.package.manifest
  const permissions = permissionsForManifest(manifest)
  const scopes = settingsScopes(plugin)
  const tools = Object.entries(manifest.tools ?? {}).map(([name, tool]) => ({ name, description: tool.description }))
  return (
    <View style={{ flex: 1 }}>
      <ViewHeader title={manifest.title} meta={manifest.id} onBack={backToPluginList} />
      <Scroll style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 18, paddingVertical: 14, gap: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 28, height: 28 }}>
              {pluginIcon(manifest.icon)}
              <If when={plugin.dev !== undefined}>
                <DevDot />
              </If>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ color: C.text, fontSize: 18, fontWeight: 600 }}>{manifest.title}</Text>
                <If when={plugin.dev !== undefined}>
                  <DevLabel />
                </If>
                <If when={plugin.package.source === 'market' && plugin.dev === undefined}>
                  <Badge label="市场" tone="ok" />
                </If>
                <If when={plugin.package.source === 'local' && plugin.dev === undefined}>
                  <Badge label="本地" />
                </If>
              </View>
              <Text style={{ color: C.dim, fontSize: 12 }}>
                {`${manifest.id} · ${manifest.version} (build ${manifest.build}) · ${manifest.author}`}
              </Text>
            </View>
          </View>
          <Text style={{ color: C.text, fontSize: 14, lineHeight: 21 }}>{manifest.description}</Text>

          <View style={{ flexDirection: 'row', gap: 16 }}>
            <View style={{ flex: 1, padding: 12, borderRadius: 10, backgroundColor: C.card, gap: 2 }}>
              <Text style={{ color: C.faint, fontSize: 11 }}>命令</Text>
              <Text style={{ color: C.text, fontSize: 18, fontWeight: 600 }}>{`${manifest.commands.length}`}</Text>
            </View>
            <View style={{ flex: 1, padding: 12, borderRadius: 10, backgroundColor: C.card, gap: 2 }}>
              <Text style={{ color: C.faint, fontSize: 11 }}>小组件</Text>
              <Text style={{ color: C.text, fontSize: 18, fontWeight: 600 }}>{`${manifest.widgets?.length ?? 0}`}</Text>
            </View>
            <View style={{ flex: 1, padding: 12, borderRadius: 10, backgroundColor: C.card, gap: 2 }}>
              <Text style={{ color: C.faint, fontSize: 11 }}>权限</Text>
              <Text style={{ color: C.text, fontSize: 18, fontWeight: 600 }}>{`${permissions.capabilities.length}`}</Text>
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ color: C.dim, fontSize: 12, fontWeight: 600 }}>命令</Text>
            <Each of={manifest.commands} key={(command) => command.name}>
              {(command) => (
                <CommandCard
                  title={command().title}
                  meta={PLUGIN_MODE_LABELS[command().mode] ?? command().mode}
                  description={command().description ?? command().subtitle}
                  tags={[
                    ...(command().trigger ? [`触发：${triggerSummary(command().trigger!)}`] : []),
                    ...((command().keywords ?? []).length > 0 ? [`关键词：${(command().keywords ?? []).join('、')}`] : []),
                    ...((command().arguments ?? []).length > 0 ? [`${(command().arguments ?? []).length} 个参数`] : []),
                    ...((command().preferences ?? []).length > 0 ? [`${(command().preferences ?? []).length} 个命令偏好`] : []),
                    ...(command().schedule ? [`定时：${command().schedule!.interval}`] : []),
                  ]}
                />
              )}
            </Each>
          </View>

          <If when={(manifest.widgets?.length ?? 0) > 0}>
            <View style={{ gap: 6 }}>
              <Text style={{ color: C.dim, fontSize: 12, fontWeight: 600 }}>小组件</Text>
              <Each of={manifest.widgets ?? []} key={(widget) => widget.name}>
                {(widget) => (
                  <CommandCard
                    title={widget().title}
                    meta={(widget().sizes ?? []).join(' / ')}
                    description={widget().refresh ? `刷新间隔 ${widget().refresh}` : undefined}
                  />
                )}
              </Each>
            </View>
          </If>

          <If when={tools.length > 0}>
            <View style={{ gap: 6 }}>
              <Text style={{ color: C.dim, fontSize: 12, fontWeight: 600 }}>AI 工具</Text>
              <Each of={tools} key={(tool) => tool.name}>
                {(tool) => <CommandCard title={tool().name} meta="tool" description={tool().description} />}
              </Each>
            </View>
          </If>

          <If when={(manifest.mcp?.length ?? 0) > 0}>
            <View style={{ gap: 6 }}>
              <Text style={{ color: C.dim, fontSize: 12, fontWeight: 600 }}>MCP 服务器</Text>
              <Each of={manifest.mcp ?? []} key={(server) => server.name}>
                {(server) => (
                  <CommandCard
                    title={server().name}
                    meta={server().transport}
                    description={server().url ?? [server().command, ...(server().args ?? [])].filter(Boolean).join(' ')}
                  />
                )}
              </Each>
            </View>
          </If>

          <If when={(manifest.skills?.length ?? 0) > 0}>
            <View style={{ gap: 6 }}>
              <Text style={{ color: C.dim, fontSize: 12, fontWeight: 600 }}>Agent Skills</Text>
              <Each of={manifest.skills ?? []} key={(skill) => skill.name}>
                {(skill) => (
                  <CommandCard
                    title={skill().title ?? skill().name}
                    meta={skill().version ? `v${skill().version}` : 'skill'}
                    description={skill().entry}
                  />
                )}
              </Each>
            </View>
          </If>

          <If when={manifest.resources !== undefined}>
            <View style={{ gap: 6 }}>
              <Text style={{ color: C.dim, fontSize: 12, fontWeight: 600 }}>资源提供器</Text>
              <CommandCard title="plugin:// 资源" meta="resources" description={manifest.resources?.entry} />
            </View>
          </If>

          <View style={{ gap: 6 }}>
            <Text style={{ color: C.dim, fontSize: 12, fontWeight: 600 }}>所需权限</Text>
            <If
              when={permissions.capabilities.length > 0}
              else={<Text style={{ color: C.faint, fontSize: 13 }}>未声明特殊权限</Text>}
            >
              <Each of={permissions.capabilities} key={(capability) => capability.name}>
                {(capability) => (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 }}>
                    <Badge
                      label={capability().risk === 'high' ? '高' : capability().risk === 'medium' ? '中' : '低'}
                      tone={capability().risk === 'high' ? 'accent' : 'dim'}
                    />
                    <Text style={{ color: C.text, fontSize: 13 }}>{capability().label}</Text>
                    <Text style={{ color: C.faint, fontSize: 12 }}>{capability().description}</Text>
                  </View>
                )}
              </Each>
            </If>
          </View>

          <If when={plugin.dev !== undefined}>
            <View style={{ gap: 4, padding: 12, borderRadius: 10, backgroundColor: C.accentSoft }}>
              <Text style={{ color: C.accent, fontSize: 12, fontWeight: 600 }}>开发模式</Text>
              <Text style={{ color: C.dim, fontSize: 12 }}>
                {`来自本地开发服务（rev ${plugin.dev?.revision ?? 0}）；保存源码会自动刷新，断开后恢复同 id 的已安装版本。`}
              </Text>
            </View>
          </If>
        </View>
      </Scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.hairline }}>
        <If when={scopes.length > 0}>
          <View onPress={pluginCenterSettings} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: C.card }}>
            <Text style={{ color: C.text, fontSize: 13 }}>打开设置</Text>
          </View>
        </If>
        <If when={plugin.dev !== undefined}>
          <View onPress={pluginCenterDisconnect} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: C.card }}>
            <Text style={{ color: C.text, fontSize: 13 }}>断开连接</Text>
          </View>
        </If>
        <If when={plugin.dev === undefined}>
          <View onPress={pluginCenterRollback} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: C.card }}>
            <Text style={{ color: C.text, fontSize: 13 }}>回滚到上一版本</Text>
          </View>
          <View
            onPress={() =>
              confirmation.set({
                title: '卸载插件',
                message: `确定卸载「${manifest.title}」？它的命令、设置和偏好都会移除。`,
                confirmLabel: '卸载',
                onConfirm: pluginCenterUninstall,
              })
            }
            style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: C.errSoft }}
          >
            <Text style={{ color: C.err, fontSize: 13 }}>卸载插件</Text>
          </View>
        </If>
        <View style={{ flex: 1 }} />
        <View onPress={pluginCenterReload} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: C.card }}>
          <Text style={{ color: C.text, fontSize: 13 }}>重载</Text>
        </View>
      </View>
      <Toast />
    </View>
  )
}
