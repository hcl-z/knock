import { Scroll, Text, View, keymap } from 'nsh'
import { triggerList, type PluginTrigger } from '../../plugins/types'
import { permissionsForManifest } from '../../plugins/capabilities'
import { renderIcon } from '../../icons'
import { actionsOpen, confirmation, pluginCenterQuery, pluginCenterSelected } from '../state'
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
import { DevDot, DevLabel, PageHeader, PluginIconTile, SearchField } from '../components'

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

function SectionTitle(props: { title: string }) {
  return (
    <Text style={{ marginBottom: 7, paddingHorizontal: 4, color: C.dim, fontSize: 12.5, fontWeight: 600 }}>
      {props.title}
    </Text>
  )
}

function Card(props: { children?: unknown }) {
  return (
    <View
      style={{
        backgroundColor: C.card,
        borderRadius: 16,
        overflow: 'hidden',
        boxShadow: `0 1px 2px ${C.shadow}`,
      }}
    >
      {props.children as any}
    </View>
  )
}

function ActionButtonSmall(props: { label: string; danger?: boolean; onPress: () => void }) {
  return (
    <View
      role="button"
      accessibilityLabel={props.label}
      onPress={props.onPress}
      hoverStyle={{ opacity: 0.78 }}
      activeStyle={{ scale: 0.97 }}
      style={{
        paddingHorizontal: 13,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: props.danger ? C.errSoft : C.chip,
      }}
    >
      <Text style={{ color: props.danger ? C.err : C.text, fontSize: 13, fontWeight: 500 }}>{props.label}</Text>
    </View>
  )
}

export function PluginsView() {
  keymap.bind('enter', () => {
    if (actionsOpen() || confirmation()) return
    const plugin = selectedPlugin()
    if (plugin && settingsScopes(plugin).length > 0) pluginCenterSettings()
  })
  return (
    <If when={selectedPlugin() !== null} else={<PluginList />}>
      <PluginDetail />
    </If>
  )
}

function PluginList() {
  return (
    <View style={{ flex: 1 }}>
      <PageHeader
        title="插件管理"
        meta={`${pluginCenterList().length} 个插件`}
        onBack={closePluginCenter}
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <SearchField
              value={() => pluginCenterQuery()}
              onChange={(value) => pluginCenterQuery.set(value)}
              placeholder="搜索已安装插件…"
            />
            <ActionButtonSmall label="重载" onPress={pluginCenterReload} />
          </View>
        }
      />
      <Scroll style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 20, paddingBottom: 112 }}>
          <If when={pluginCenterList().length === 0} else={
            <Card>
              <Each of={pluginCenterList()} key={(plugin) => plugin.package.manifest.id}>
                {(plugin, index) => (
                  <View
                    role="button"
                    accessibilityLabel={plugin().package.manifest.title}
                    onPress={() => pluginCenterSelected.set(plugin().package.manifest.id)}
                    hoverStyle={{ backgroundColor: C.hover }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 13,
                      paddingHorizontal: 14,
                      paddingVertical: 11,
                      borderTopWidth: index() === 0 ? 0 : 1,
                      borderTopColor: C.hairline,
                    }}
                  >
                    <View style={{ width: 38, height: 38, flexShrink: 0 }}>
                      <PluginIconTile plugin={plugin()} icon={plugin().package.manifest.icon} size={38} />
                      <If when={plugin().dev !== undefined}>
                        <DevDot />
                      </If>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                        <Text style={{ color: C.text, fontSize: 15, fontWeight: 600 }}>{plugin().package.manifest.title}</Text>
                        <Text style={{ color: C.faint, fontSize: 12 }}>
                          {`${plugin().package.manifest.version}+${plugin().package.manifest.build}`}
                        </Text>
                        <If when={plugin().dev !== undefined}>
                          <DevLabel />
                        </If>
                      </View>
                      <Text style={{ marginTop: 2, color: C.dim, fontSize: 12.5, numberOfLines: 1, textOverflow: 'ellipsis' }}>
                        {plugin().package.manifest.description}
                      </Text>
                    </View>
                    <Text style={{ color: C.dim, fontSize: 12.5, flexShrink: 0 }}>
                      {`${plugin().package.manifest.commands.length} 条命令`}
                    </Text>
                    {renderIcon('chevron-right', 15, C.faint, 1.8)}
                  </View>
                )}
              </Each>
            </Card>
          }>
            <View style={{ alignItems: 'center', gap: 7, paddingTop: 54, paddingHorizontal: 24 }}>
              {renderIcon('package-x', 34, C.faint, 1.5)}
              <Text style={{ color: C.text, fontSize: 15, fontWeight: 500 }}>
                {pluginCenterQuery().trim() ? '没有匹配的插件' : '还没有安装插件'}
              </Text>
              <Text style={{ color: C.dim, fontSize: 13, textAlign: 'center' }}>
                在插件市场下载，或用 knock dev 连接本地开发插件
              </Text>
            </View>
          </If>
        </View>
      </Scroll>
    </View>
  )
}

function CommandCard(props: { title: string; meta: string; description?: string; tags?: string[] }) {
  return (
    <View style={{ paddingHorizontal: 14, paddingVertical: 10, gap: 3 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ color: C.text, fontSize: 14, fontWeight: 600 }}>{props.title}</Text>
        <Badge label={props.meta} />
      </View>
      <If when={Boolean(props.description)}>
        <Text style={{ color: C.dim, fontSize: 12.5 }}>{props.description}</Text>
      </If>
      <If when={(props.tags?.length ?? 0) > 0}>
        <Text style={{ color: C.faint, fontSize: 11.5 }}>{(props.tags ?? []).join(' · ')}</Text>
      </If>
    </View>
  )
}

function PluginDetail() {
  const plugin = () => selectedPlugin()
  const manifest = () => plugin()?.package.manifest ?? null
  const scopes = () => {
    const current = plugin()
    return current ? settingsScopes(current) : []
  }
  const permissions = () => {
    const current = manifest()
    return current ? permissionsForManifest(current) : { capabilities: [] }
  }
  const tools = () => Object.entries(manifest()?.tools ?? {}).map(([name, tool]) => ({ name, description: tool.description }))
  return (
    <View style={{ flex: 1 }}>
      <PageHeader title={manifest()?.title ?? ''} meta={manifest()?.id ?? ''} onBack={backToPluginList} />
      <Scroll style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 20, paddingBottom: 112, gap: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <View style={{ width: 72, height: 72, flexShrink: 0 }}>
              <If when={plugin() !== null}>
                <PluginIconTile plugin={plugin()} icon={manifest()?.icon ?? null} size={72} />
              </If>
              <If when={plugin()?.dev !== undefined}>
                <DevDot />
              </If>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                <Text style={{ color: C.text, fontSize: 24, fontWeight: 700, letterSpacing: -0.3 }}>
                  {manifest()?.title ?? ''}
                </Text>
                <If when={plugin()?.dev !== undefined}>
                  <DevLabel />
                </If>
                <If when={plugin()?.package.source === 'market' && plugin()?.dev === undefined}>
                  <Badge label="市场" tone="ok" />
                </If>
                <If when={plugin()?.package.source === 'local' && plugin()?.dev === undefined}>
                  <Badge label="本地" />
                </If>
              </View>
              <Text style={{ marginTop: 4, color: C.dim, fontSize: 12.5 }}>
                {`${manifest()?.version ?? ''} (build ${manifest()?.build ?? ''}) · ${manifest()?.author ?? ''}`}
              </Text>
            </View>
          </View>
          <Text style={{ color: C.text, fontSize: 14, lineHeight: 21 }}>{manifest()?.description ?? ''}</Text>

          <View
            style={{
              flexDirection: 'row',
              backgroundColor: C.card,
              borderRadius: 16,
              overflow: 'hidden',
              boxShadow: `0 1px 2px ${C.shadow}`,
            }}
          >
            <View style={{ flex: 1, alignItems: 'center', paddingVertical: 12 }}>
              <Text style={{ color: C.faint, fontSize: 11 }}>命令</Text>
              <Text style={{ color: C.text, fontSize: 18, fontWeight: 600 }}>{`${manifest()?.commands.length ?? 0}`}</Text>
            </View>
            <View style={{ width: 1, backgroundColor: C.hairline, marginVertical: 10 }} />
            <View style={{ flex: 1, alignItems: 'center', paddingVertical: 12 }}>
              <Text style={{ color: C.faint, fontSize: 11 }}>小组件</Text>
              <Text style={{ color: C.text, fontSize: 18, fontWeight: 600 }}>{`${manifest()?.widgets?.length ?? 0}`}</Text>
            </View>
            <View style={{ width: 1, backgroundColor: C.hairline, marginVertical: 10 }} />
            <View style={{ flex: 1, alignItems: 'center', paddingVertical: 12 }}>
              <Text style={{ color: C.faint, fontSize: 11 }}>权限</Text>
              <Text style={{ color: C.text, fontSize: 18, fontWeight: 600 }}>{`${permissions().capabilities.length}`}</Text>
            </View>
          </View>

          <View>
            <SectionTitle title="命令" />
            <Card>
              <Each of={manifest()?.commands ?? []} key={(command) => command.name}>
                {(command, index) => (
                  <View style={{ borderTopWidth: index() === 0 ? 0 : 1, borderTopColor: C.hairline }}>
                    <CommandCard
                      title={command().title}
                      meta={PLUGIN_MODE_LABELS[command().mode] ?? command().mode}
                      description={command().description ?? command().subtitle}
                      tags={[
                        ...triggerList(command().trigger).map((trigger) => `触发：${triggerSummary(trigger)}`),
                        ...((command().keywords ?? []).length > 0 ? [`关键词：${(command().keywords ?? []).join('、')}`] : []),
                        ...((command().arguments ?? []).length > 0 ? [`${(command().arguments ?? []).length} 个参数`] : []),
                        ...((command().preferences ?? []).length > 0 ? [`${(command().preferences ?? []).length} 个命令偏好`] : []),
                        ...(command().schedule ? [`定时：${command().schedule!.interval}`] : []),
                      ]}
                    />
                  </View>
                )}
              </Each>
            </Card>
          </View>

          <If when={(manifest()?.widgets?.length ?? 0) > 0}>
            <View>
              <SectionTitle title="小组件" />
              <Card>
                <Each of={manifest()?.widgets ?? []} key={(widget) => widget.name}>
                  {(widget, index) => (
                    <View style={{ borderTopWidth: index() === 0 ? 0 : 1, borderTopColor: C.hairline }}>
                      <CommandCard
                        title={widget().title}
                        meta={(widget().sizes ?? []).join(' / ')}
                        description={widget().refresh ? `刷新间隔 ${widget().refresh}` : undefined}
                      />
                    </View>
                  )}
                </Each>
              </Card>
            </View>
          </If>

          <If when={tools().length > 0}>
            <View>
              <SectionTitle title="AI 工具" />
              <Card>
                <Each of={tools()} key={(tool) => tool.name}>
                  {(tool, index) => (
                    <View style={{ borderTopWidth: index() === 0 ? 0 : 1, borderTopColor: C.hairline }}>
                      <CommandCard title={tool().name} meta="tool" description={tool().description} />
                    </View>
                  )}
                </Each>
              </Card>
            </View>
          </If>

          <If when={(manifest()?.mcp?.length ?? 0) > 0}>
            <View>
              <SectionTitle title="MCP 服务器" />
              <Card>
                <Each of={manifest()?.mcp ?? []} key={(server) => server.name}>
                  {(server, index) => (
                    <View style={{ borderTopWidth: index() === 0 ? 0 : 1, borderTopColor: C.hairline }}>
                      <CommandCard
                        title={server().name}
                        meta={server().transport}
                        description={server().url ?? [server().command, ...(server().args ?? [])].filter(Boolean).join(' ')}
                      />
                    </View>
                  )}
                </Each>
              </Card>
            </View>
          </If>

          <If when={(manifest()?.skills?.length ?? 0) > 0}>
            <View>
              <SectionTitle title="Agent Skills" />
              <Card>
                <Each of={manifest()?.skills ?? []} key={(skill) => skill.name}>
                  {(skill, index) => (
                    <View style={{ borderTopWidth: index() === 0 ? 0 : 1, borderTopColor: C.hairline }}>
                      <CommandCard
                        title={skill().title ?? skill().name}
                        meta={skill().version ? `v${skill().version}` : 'skill'}
                        description={skill().entry}
                      />
                    </View>
                  )}
                </Each>
              </Card>
            </View>
          </If>

          <If when={manifest()?.resources !== undefined}>
            <View>
              <SectionTitle title="资源提供器" />
              <Card>
                <CommandCard title="plugin:// 资源" meta="resources" description={manifest()?.resources?.entry} />
              </Card>
            </View>
          </If>

          <View>
            <SectionTitle title="所需权限" />
            <Card>
              <If
                when={permissions().capabilities.length > 0}
                else={
                  <View style={{ paddingHorizontal: 14, paddingVertical: 14 }}>
                    <Text style={{ color: C.faint, fontSize: 13 }}>未声明特殊权限</Text>
                  </View>
                }
              >
                <Each of={permissions().capabilities} key={(capability) => capability.name}>
                  {(capability, index) => (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        paddingHorizontal: 14,
                        paddingVertical: 9,
                        borderTopWidth: index() === 0 ? 0 : 1,
                        borderTopColor: C.hairline,
                      }}
                    >
                      <Badge
                        label={capability().risk === 'high' ? '高' : capability().risk === 'medium' ? '中' : '低'}
                        tone={capability().risk === 'high' ? 'accent' : 'dim'}
                      />
                      <Text style={{ color: C.text, fontSize: 13 }}>{capability().label}</Text>
                      <Text style={{ flex: 1, color: C.faint, fontSize: 12, numberOfLines: 1, textOverflow: 'ellipsis' }}>
                        {capability().description}
                      </Text>
                    </View>
                  )}
                </Each>
              </If>
            </Card>
          </View>

          <If when={plugin()?.dev !== undefined}>
            <View style={{ gap: 4, padding: 13, borderRadius: 14, backgroundColor: C.accentSoft }}>
              <Text style={{ color: C.accent, fontSize: 12.5, fontWeight: 600 }}>开发模式</Text>
              <Text style={{ color: C.dim, fontSize: 12.5, lineHeight: 18 }}>
                {`来自本地开发服务（rev ${plugin()?.dev?.revision ?? 0}）；保存源码会自动刷新，断开后恢复同 id 的已安装版本。`}
              </Text>
            </View>
          </If>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <If when={scopes().length > 0}>
              <ActionButtonSmall label="打开设置" onPress={pluginCenterSettings} />
            </If>
            <If when={plugin()?.dev !== undefined}>
              <ActionButtonSmall label="断开连接" onPress={pluginCenterDisconnect} />
            </If>
            <If when={plugin()?.dev === undefined}>
              <ActionButtonSmall label="回滚到上一版本" onPress={pluginCenterRollback} />
              <ActionButtonSmall
                label="卸载插件"
                danger
                onPress={() =>
                  confirmation.set({
                    title: '卸载插件',
                    message: `确定卸载「${manifest()?.title ?? ''}」？它的命令、设置和偏好都会移除。`,
                    confirmLabel: '卸载',
                    onConfirm: pluginCenterUninstall,
                  })
                }
              />
            </If>
            <ActionButtonSmall label="重载" onPress={pluginCenterReload} />
          </View>
        </View>
      </Scroll>
    </View>
  )
}
